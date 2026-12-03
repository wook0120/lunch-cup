import fs from 'fs';
import path from 'path';

interface IssuePayload {
  issue?: {
    number: number;
    title: string;
    body: string;
  };
}

interface FileChange {
  path: string;
  action: 'upsert' | 'delete';
  content?: string;
}

interface GeminiCodeResponse {
  files: FileChange[];
  prTitle: string;
  summary: string;
}

const ALLOWED_EXTENSIONS = new Set(['.ts', '.tsx', '.css', '.html']);

function collectSourceFiles(dir: string, baseDir: string, result: Record<string, string>) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(fullPath, baseDir, result);
    } else if (entry.isFile() && ALLOWED_EXTENSIONS.has(path.extname(entry.name))) {
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      result[relPath] = fs.readFileSync(fullPath, 'utf8');
    }
  }
}

function isSafeTargetPath(relPath: string): boolean {
  const normalized = path.posix.normalize(relPath);
  if (normalized.startsWith('/') || normalized.includes('..')) {
    return false;
  }
  return normalized === 'index.html' || normalized.startsWith('src/');
}

async function main() {
  const geminiApiKey = process.env.GEMINI_API_KEY;
  if (!geminiApiKey) {
    console.error('Error: GEMINI_API_KEY is not set.');
    process.exit(1);
  }

  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath || !fs.existsSync(eventPath)) {
    console.error('Error: GITHUB_EVENT_PATH not found.');
    process.exit(1);
  }

  const eventData: IssuePayload = JSON.parse(fs.readFileSync(eventPath, 'utf8'));
  const issue = eventData.issue;

  if (!issue) {
    console.log('No issue found in event payload.');
    return;
  }

  console.log(`Processing Code Issue #${issue.number}: "${issue.title}"`);

  const rootDir = process.cwd();
  const sourceFiles: Record<string, string> = {};

  const srcDir = path.join(rootDir, 'src');
  if (fs.existsSync(srcDir)) {
    collectSourceFiles(srcDir, rootDir, sourceFiles);
  }

  for (const extraFile of ['index.html', 'package.json']) {
    const extraPath = path.join(rootDir, extraFile);
    if (fs.existsSync(extraPath)) {
      sourceFiles[extraFile] = fs.readFileSync(extraPath, 'utf8');
    }
  }

  const codebaseContext = Object.entries(sourceFiles)
    .map(([filePath, content]) => `=== FILE: ${filePath} ===\n${content}`)
    .join('\n\n');

  const systemPrompt = `You are a senior React + TypeScript + Vite + Tailwind CSS v4 developer working on the "과천 지정타 점심 월드컵 & 1초 룰렛" web app.
Your job is to implement the requested feature, UI change, or bug fix from the user's GitHub Issue.

Rules:
1. Only modify or create files under "src/" or "index.html". Do NOT modify package.json or add new npm dependencies.
2. Follow the existing TypeScript types in "src/types/index.ts" and ensure strict TypeScript compilation ("tsc -b && vite build") will pass with zero errors or unused imports/variables.
3. Keep existing features intact and match the app's existing UI style (Tailwind CSS v4, lucide-react icons, Korean UI copy).
4. Return ONLY a valid JSON object (no markdown fences, no extra text) in this exact shape:
{
  "files": [
    {
      "path": "src/components/Example.tsx",
      "action": "upsert",
      "content": "<FULL_UPDATED_FILE_CONTENT>"
    }
  ],
  "prTitle": "feat: <short concise title in Korean>",
  "summary": "<Polite Korean summary explaining what files were changed and what the user can test in the preview>"
}
5. For "upsert", always provide the COMPLETE file content (never partial diffs).`;

  const userPrompt = `[GitHub Issue #${issue.number}]
Title: ${issue.title}
Content:
${issue.body || '(내용 없음)'}

[Current Codebase]
${codebaseContext}
`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiApiKey}`;

  console.log('Sending codebase and issue to Gemini API...');
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: systemPrompt }, { text: userPrompt }],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Gemini API call failed:', response.status, errorText);
    process.exit(1);
  }

  const result = await response.json();
  const textOutput = result?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!textOutput) {
    console.error('No content returned from Gemini.');
    process.exit(1);
  }

  let parsed: GeminiCodeResponse;
  try {
    parsed = JSON.parse(textOutput);
  } catch (err) {
    console.error('Failed to parse JSON response from Gemini:', textOutput);
    process.exit(1);
  }

  if (!Array.isArray(parsed.files) || parsed.files.length === 0) {
    console.log('Gemini returned no file changes.');
    fs.writeFileSync(
      path.join(rootDir, 'pr_meta.json'),
      JSON.stringify({
        prTitle: parsed.prTitle || `feat: Issue #${issue.number}`,
        summary: parsed.summary || '수정할 코드 변경사항이 생성되지 않았습니다.',
      }),
      'utf8'
    );
    return;
  }

  for (const change of parsed.files) {
    if (!isSafeTargetPath(change.path)) {
      console.error(`Blocked unsafe path: ${change.path}`);
      process.exit(1);
    }

    const targetPath = path.join(rootDir, change.path);
    if (change.action === 'delete') {
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
        console.log(`Deleted: ${change.path}`);
      }
    } else if (change.action === 'upsert') {
      if (typeof change.content !== 'string') {
        console.error(`Missing content for upsert: ${change.path}`);
        process.exit(1);
      }
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, change.content, 'utf8');
      console.log(`Updated: ${change.path}`);
    }
  }

  fs.writeFileSync(
    path.join(rootDir, 'pr_meta.json'),
    JSON.stringify({
      prTitle: parsed.prTitle || `feat: ${issue.title}`,
      summary: parsed.summary || '요청하신 코드 변경사항을 PR로 반영했습니다.',
    }),
    'utf8'
  );
  console.log('Saved pr_meta.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
