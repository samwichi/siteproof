// PostToolUse hook：改完 .js 檔後，找出會得到 UTC 日期的寫法 / After a .js file is changed, find code that gives the UTC date
// toISOString() 是 UTC：台灣時間 08:00 前會得到前一天。專案慣例是在 SQL 用 DATE_FORMAT（連線時區 +08:00）
// toISOString() is UTC: before 08:00 in Taiwan it gives the day before. The convention of the project is DATE_FORMAT in SQL (connection time zone +08:00)
const fs = require('fs');

// 會出錯的寫法 / The patterns that give a wrong date
const PATTERNS = [
    /toISOString\(\)\s*\.\s*(slice|substring|substr)\(\s*0\s*,\s*10\s*\)/,
    /toISOString\(\)\s*\.\s*split\(\s*['"]T['"]\s*\)/
];

let input = '';
process.stdin.on('data', chunk => { input += chunk; });
process.stdin.on('end', () => {
    let filePath = '';
    try {
        const data = JSON.parse(input);
        filePath = (data.tool_input && data.tool_input.file_path) || '';
    }
    catch (err) {
        process.exit(0);
    }
    const normalized = filePath.replace(/\\/g, '/');
    if (!/\.(js|mjs|cjs)$/i.test(normalized) || normalized.includes('/node_modules/')) process.exit(0);

    let lines;
    try { lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/); }
    catch (err) { process.exit(0); }                          // 檔案被刪了就不檢查 / File removed: nothing to check

    const hits = [];
    lines.forEach((line, i) => {
        // 同一行有 tz-ok 註記代表已刻意換算成台灣時間，不回報 / A tz-ok comment on the line means it is already shifted to Taiwan time on purpose
        if (PATTERNS.some(p => p.test(line)) && !line.includes('tz-ok')) hits.push('  第 ' + (i + 1) + ' 行 / line ' + (i + 1) + ': ' + line.trim());
    });
    if (hits.length === 0) process.exit(0);

    // decision "block" 會把原因回報給 Claude，讓它修正（檔案已經改好，不會被還原）
    // decision "block" gives the reason to Claude so that it fixes the code (the edit itself is already done)
    const reason = filePath + ' 用 toISOString() 取日期，這是 UTC 日期，台灣時間 08:00 前會少一天：\n' + hits.join('\n') +
        '\n請改成台灣時間：資料庫的值在 SQL 用 DATE_FORMAT(欄位, \'%Y-%m-%d\')；JS 的現在時間用 ' +
        "new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' })。";
    process.stdout.write(JSON.stringify({ decision: 'block', reason: reason }));
    process.exit(0);
});
