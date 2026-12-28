# iPAS AI應用規劃師 備考網站

| 檔案 | 內容 |
|---|---|
| index.html | 版面與每週教材 |
| style.css | 字體、顏色、版面樣式 |
| js/app.js | 頁面切換、便利貼、筆記、測驗功能 |
| js/auth.js | Google 登入與授權帳號 |
| js/sync.js | 雲端同步 |
| js/review.js | 錯題本、便利貼標籤、筆記分類 |
| js/plan.js | 進度追蹤、考試日期倒數、考前清單 |
| js/router.js | 每一頁的網址（#名稱）與上一頁 |
| data/weeks.js | 每週小考 |
| data/guide-supplement.js | 指引補充題目，以及第4、8、12、13、15週併題後的小考 |
| data/mocks.js | 模擬考 |
| data/exam-年-梯次-科目.js | 歷屆考卷，一份一個檔 |

## 新增一份考卷
1. 複製任一個 data/exam-*.js，改檔名與裡面的 id、chip、label、title、date、questions。
2. 在 index.html 的「題庫」註解下方加一行 <script src="data/新檔名.js"></script>。
3. 兩個檔案一起上傳。

id 不要重複，格式 e＋年份＋梯次＋_科目，例如 e1161_1。已上線的 id 不要改，作答紀錄靠它對應。
