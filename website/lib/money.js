// SQL 裡的價格格式，給所有顯示價格的頁面共用 / The price format in SQL, shared by every page that shows prices.
// 整數不帶小數（2,400），其他帶 2 位小數（179.10）/ A whole number without decimals (2,400), else with 2 decimals (179.10).
// column 只能放我們自己寫的 SQL，不能放使用者輸入 / column must be SQL written by us, never input from the user.
const money = column => `IF(${column} = ROUND(${column}), FORMAT(${column}, 0), FORMAT(${column}, 2))`;

module.exports = { money };
