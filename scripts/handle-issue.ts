import fs from 'fs';
import path from 'path';

interface IssuePayload {
  issue?: {
    number: number;
    title: string;
    body: string;
    user?: {
      login: string;
    };
  };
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

  const issueTitle = issue.title;
  const issueBody = issue.body || '';
  const issueNumber = issue.number;

  console.log(`Processing Issue #${issueNumber}: "${issueTitle}"`);

  // Target file: src/data/menus.ts
  const menusFilePath = path.join(process.cwd(), 'src', 'data', 'menus.ts');
  if (!fs.existsSync(menusFilePath)) {
    console.error(`File not found: ${menusFilePath}`);
    process.exit(1);
  }

  const currentMenusCode = fs.readFileSync(menusFilePath, 'utf8');

  const systemPrompt = `You are an expert TypeScript developer for a food recommendation web app called "과천 지정타 점심 월드컵".
Your job is to update 'src/data/menus.ts' based on the user's GitHub Issue request.

Requirements:
1. You MUST read the user's issue request and the current 'src/data/menus.ts' code.
2. If the user wants to add, modify, delete, or update restaurants or menus:
   - Ensure you follow the MenuItem type definition in menus.ts:
     export interface MenuItem {
       id: string;
       name: string;
       category: string;
       tags: string[];
       isSpicy?: boolean;
       building: string;
       floor: string;
       description: string;
       isGwacheonTori?: boolean;
       distance?: string;
       naverMapUrl?: string;
       kakaoMapUrl?: string;
     }
   - Generate unique id strings (e.g. english transliteration or slug).
   - Maintain the category, valid buildings (디테크타워, 스마트케이 A동/B동, 갈현동, 등), and tags.
   - If user mentions "과천토리" or "지역화폐", set isGwacheonTori: true.
3. Return ONLY a valid JSON object in the following format (no markdown backticks, no extra text):
{
  "updatedCode": "<FULL_UPDATED_TYPESCRIPT_FILE_CONTENT>",
  "summary": "<A short polite Korean summary of what was updated, suitable for a GitHub issue reply>"
}
4. DO NOT break TypeScript syntax or remove other restaurants unless specifically asked. Return the FULL file content in updatedCode so it can be written directly to 'src/data/menus.ts'.`;

  const userPrompt = `[GitHub Issue #${issueNumber}]
Title: ${issueTitle}
Content:
${issueBody}

[Current src/data/menus.ts]
${currentMenusCode}
`;

  // Call Gemini API (gemini-2.5-flash or gemini-1.5-flash)
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`;

  console.log('Sending request to Gemini API...');
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: systemPrompt },
            { text: userPrompt }
          ]
        }
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2
      }
    })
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

  let parsed: { updatedCode: string; summary: string };
  try {
    parsed = JSON.parse(textOutput);
  } catch (err) {
    console.error('Failed to parse JSON response from Gemini:', textOutput);
    process.exit(1);
  }

  if (!parsed.updatedCode) {
    console.error('Gemini did not return updatedCode.');
    process.exit(1);
  }

  // Write updated code back to menus.ts
  fs.writeFileSync(menusFilePath, parsed.updatedCode, 'utf8');
  console.log('Successfully updated src/data/menus.ts!');

  // Export summary to GITHUB_OUTPUT or a temp file for comment
  const commentBody = `🤖 **Gemini AI 자동 반영 완료!**\n\n${parsed.summary}\n\n*커밋이 main에 반영되었으며, 곧 자동으로 배포됩니다.* 🚀`;
  fs.writeFileSync(path.join(process.cwd(), 'ai_summary.txt'), commentBody, 'utf8');
  console.log('Summary written to ai_summary.txt');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
