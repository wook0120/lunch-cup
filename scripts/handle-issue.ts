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
   - Ensure you follow the exact MenuItem type definition from 'src/types/index.ts':
     export type FoodCategory = 'all' | 'korean' | 'japanese' | 'chinese' | 'western' | 'diet' | 'asian';
     export interface MenuItem {
       id: string;
       name: string;
       category: FoodCategory; // Never use 'all' for an item; pick one of korean, japanese, chinese, western, diet, asian
       emoji: string;
       tagline: string;
       image: string; // Reuse a suitable image URL from existing items in menus.ts or a valid Wikimedia/Unsplash URL
       location?: string; // e.g. "디테크타워 1층", "스마트케이 A동", "스마트케이 B동", "상상자이타워", "갈현동"
       calories?: string;
       temperature?: 'hot' | 'cold' | 'warm';
       isGwacheonTori?: boolean; // 과천토리(과천지역화폐) 가맹점 여부
     }
   - Generate unique id strings starting with 'store-' (e.g. 'store-subway').
   - Match the formatting and style of existing entries in 'src/data/menus.ts'.
   - If user mentions "과천토리" or "지역화폐", set isGwacheonTori: true (default to true if unsure, false if explicitly stated not accepted).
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

  // Call Gemini API (gemini-3.5-flash-lite)
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiApiKey}`;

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
