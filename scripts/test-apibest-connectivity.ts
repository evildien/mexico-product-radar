/**
 * apibest.ai 最小连通性测试
 * 用法：$env:APIBEST_API_KEY="<key>"; npx tsx scripts/test-apibest-connectivity.ts
 */

const BASE = "https://apibest.ai/v1/chat/completions";
const MODEL = "gpt-5.6-sol";

async function main() {
  const apiKey = process.env.APIBEST_API_KEY;
  if (!apiKey) {
    console.error("❌ APIBEST_API_KEY 未设置");
    console.error("请先运行: Get-Content .env | ForEach-Object { ... }");
    process.exit(1);
  }

  console.log(`→ 连接 ${BASE}`);
  console.log(`→ 模型: ${MODEL}`);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);

    const response = await fetch(BASE, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "user", content: "回复 OK，不要其他内容。" }],
        max_tokens: 10,
        temperature: 0,
      }),
      signal: controller.signal,
    });

    clearTimeout(timer);

    console.log(`  HTTP ${response.status} ${response.statusText}`);

    const data = await response.json() as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
      model?: string;
    };

    const text = data.choices?.[0]?.message?.content?.trim();
    const tokens = data.usage?.total_tokens ?? 0;
    const modelReturned = data.model ?? "未知";

    if (response.ok && text) {
      console.log(`✅ 连通成功`);
      console.log(`  模型返回: ${modelReturned}`);
      console.log(`  回复内容: "${text}"`);
      console.log(`  Token 用量: ${tokens}`);
    } else if (response.status === 401 || response.status === 403) {
      console.error("❌ 认证失败，请检查 APIBEST_API_KEY 是否正确");
      process.exit(1);
    } else if (response.status === 429) {
      console.error("❌ 请求频率超限，稍后重试");
      process.exit(1);
    } else {
      console.error(`❌ 请求失败: HTTP ${response.status}`);
      console.error(JSON.stringify(data, null, 2));
      process.exit(1);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`❌ 连接失败: ${msg}`);
    process.exit(1);
  }
}

main();
