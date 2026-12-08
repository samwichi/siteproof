// PreToolUse hook：擋下 Claude 修改機密檔、上傳檔與 lock 檔 / Stop Claude from changing secret files, uploaded files and the lock file
// Claude Code 從 stdin 傳入工具呼叫的 JSON；以 exit code 2 結束代表擋下，stderr 的文字會告訴 Claude 原因
// Claude Code sends the tool call as JSON on stdin; exit code 2 blocks it, and the text on stderr tells Claude why
const path = require('path');

// 受保護的檔案 / The protected files
const RULES = [
    { test: p => p.endsWith('/website/config.js'), why: 'website/config.js 含資料庫密碼與 cookie secret，只能由開發者手動修改（範本請改 config.example.js）' },
    { test: p => path.posix.basename(p) === '.cookie-secret', why: '.cookie-secret 是登入 cookie 的簽章密鑰，外洩或改動會讓所有人被登出或可冒用身分' },
    { test: p => p.includes('/website/uploads/'), why: 'website/uploads/ 是使用者上傳的真實檔案，不可修改' },
    { test: p => path.posix.basename(p) === 'package-lock.json', why: 'package-lock.json 只能由 npm install 產生，請改 package.json 後在容器裡執行 npm install' }
];

let input = '';
process.stdin.on('data', chunk => { input += chunk; });
process.stdin.on('end', () => {
    let filePath = '';
    try {
        const data = JSON.parse(input);
        filePath = (data.tool_input && (data.tool_input.file_path || data.tool_input.notebook_path)) || '';
    }
    catch (err) {
        process.exit(0);                                      // 讀不到 JSON 就不擋 / No JSON: do not block
    }
    // 統一成小寫正斜線，Windows 路徑也能比對 / Lower case with forward slashes, so Windows paths match too
    const normalized = filePath.replace(/\\/g, '/').toLowerCase();
    const rule = RULES.find(r => r.test(normalized));
    if (rule) {
        process.stderr.write('已擋下修改 ' + filePath + '：' + rule.why + '\n');
        process.exit(2);
    }
    process.exit(0);
});
