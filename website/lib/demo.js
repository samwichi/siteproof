// 示範模式：環境變數 DEMO_MODE=1（或 true）時，介紹頁列出示範帳號，登入頁可以先填好其中一個帳號
// Demo mode: with the environment variable DEMO_MODE=1 (or true), the intro page lists the demo accounts and the login page
// can fill in one of them
// 帳號與密碼跟 website/README.md 第 2 節、database/06_sample_data.sql 的示範資料一樣，本來就是公開的
// The accounts and the password are those of the sample data (website/README.md section 2, database/06_sample_data.sql), which are public anyway
// 管理員帳號永遠不列：它的密碼不同，而且正式使用前就要刪掉 / The administrator is never listed: its password is different, and it is deleted before a real use

const PASSWORD = 'siteproof123';

// 三種角色各一個，加上一個公司管理帳號，就能走完整個流程；color 是介紹頁的角色色（.role-<color>）
// One of each role and one company account are enough for the whole flow; color is the role color of the intro page (.role-<color>)
const ACCOUNTS = [
    { email: 'pm.lin@siteproof.example.com', role: 'CONTRACTOR_PM', color: 'contractor', company: 'Formosa Build Co., Ltd.' },
    { email: 'supplier.central@siteproof.example.com', role: 'SUPPLIER', color: 'supplier', company: 'Central Hardware' },
    { email: 'inspector.wang@siteproof.example.com', role: 'INSPECTOR', color: 'inspector', company: 'Formosa Build Co., Ltd.' },
    { email: 'company.formosa@siteproof.example.com', role: 'COMPANY', color: 'system', company: 'Formosa Build Co., Ltd.' }
];

// 每次請求都重新讀環境變數（測試會在同一個程序裡開關它）/ Read on every request (the tests turn it on and off in the same process)
function isOn() {
    return ['1', 'true'].includes(String(process.env.DEMO_MODE || '').trim().toLowerCase());
}

// 示範模式時的帳號清單，否則 null / The list of accounts in demo mode, otherwise null
function accounts() {
    return isOn() ? ACCOUNTS.map(a => Object.assign({ password: PASSWORD }, a)) : null;
}

// 登入頁要先填的帳號：只有示範模式、而且是清單裡的帳號才填，其他一律不填
// The e-mail that the login page fills in: only in demo mode and only an address of the list, anything else is ignored
function loginEmail(email) {
    if (!isOn()) return null;
    const value = String(email || '').trim().toLowerCase();
    return ACCOUNTS.some(a => a.email === value) ? value : null;
}

module.exports = { accounts, loginEmail, isOn };
