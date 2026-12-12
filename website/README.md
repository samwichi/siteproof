# SiteProof website

Express 5 + express-handlebars + mysql2 + HTMX 4 + Bootstrap 5 (the technology of the laboratories).
Extra packages: `cookie-parser` (signed login cookie, as in the Express laboratory), `bcryptjs` (the passwords in `user_account` are bcrypt hashes) and `multer` (the proof documents of a company registration are uploaded files).

## 1. Run it

1. Start MySQL and run the scripts `database/01_schema.sql` to `database/06_sample_data.sql` (in this order). **If you already have the database from an older version, run all the scripts again** (`01_schema.sql` deletes the old database): the registration needs new tables and columns. If you want to keep your data, `database/07_upgrade_user_approval.sql` adds only the new column and rule of the user approval and the projects.
2. Create the database user of the website (change the IP range if your Docker network is different):

   ```sql
   CREATE USER 'siteproof'@'172.17.%' IDENTIFIED BY 'SiteProofPassword';
   GRANT ALL ON siteproof.* TO 'siteproof'@'172.17.%';
   ```

3. Start a Node.js container with this folder, as in the HTMX laboratory, and run the website:

   ```
   docker run -it --name SiteProof -p 8080:80 -v .\website:/app node bash
   cd /app
   npm install
   npm i -g nodemon
   cp config.example.js config.js        # then change the database IP in config.js (leave cookieSecret empty: a random one is made)
   nodemon -L app.js
   ```

4. Open http://localhost:8080

**Reset the demo data** (for example on the morning of the demo, because the dates of the sample data are counted from the day of the reset): run `database\reset-demo.bat` in the folder of the repository (macOS / Linux: `sh database/reset-demo.sh`). It checks that the MySQL container `siteproof-mysql` runs and has the three data files, asks before it deletes anything, saves a backup in `database/backups/` (not committed), runs `01` to `04` and `06`, and shows the number of rows and the time slots of the sample deliveries. Another container name: `set SITEPROOF_DB_CONTAINER=<name>` first. Afterwards sign out of the website and sign in again.

`config.js` is not committed (it is in `.gitignore`): the database IP is different on each computer. Commit changes of `config.example.js` instead.

## 2. Demo accounts (password of all: `siteproof123`)

| Role | E-mail |
|---|---|
| Contractor project manager | `pm.lin@siteproof.example.com` (Formosa Build, 2 projects) |
| Contractor project manager | `pm.chen@siteproof.example.com` (Pacific Civil Works, 1 project) |
| Inspector | `inspector.wang@siteproof.example.com`, `inspector.huang@siteproof.example.com` |
| Supplier | `supplier.central@siteproof.example.com`, `supplier.superior@siteproof.example.com`, `supplier.cornerstone@siteproof.example.com`, `supplier.united@siteproof.example.com` |
| Inspector of a third-party inspection company | `inspector.lee@siteproof.example.com` (Taiwan Site Inspection; appointed by Formosa Build, so he sees the deliveries of Formosa) |
| Company account (manages the users of the company) | `company.formosa@siteproof.example.com`, `company.pacific@siteproof.example.com`, `company.tsi@siteproof.example.com` (inspection company), `company.central@siteproof.example.com` (supplier) |
| **Website administrator** | `admin@siteproof.example.com` - password **`SiteProofAdmin#2026`** (not `siteproof123`) |

The administrator of the sample data is only for the demo: before a real use create your own with `node scripts/create-admin.js <e-mail> "<full name>" <password>` and delete the demo one.

**Demo mode:** start the website with the environment variable `DEMO_MODE=1` (for example `docker exec -d -w /app -e DEMO_MODE=1 SiteProof nodemon -L app.js`) and the intro page (Home when nobody is signed in) lists four of these accounts (contractor, supplier, inspector, company account) with their password, each with a button that opens the login page with the e-mail filled in. The administrator is never listed. Without `DEMO_MODE` (also with any value other than `1` or `true`) nothing is shown; never turn it on for a real use. The list is in `lib/demo.js`.

## 2.1 Registration (anybody can open it from the menu: Register)

There are two kinds of accounts:

| | Company account | User account |
|---|---|---|
| Who | A contractor, a supplier or a third-party inspection company that is new on SiteProof | A contractor project manager, a supplier or an inspector |
| How | Choose the type, enter the name and contact data (the server gives the company a random 8-digit company ID and shows it after the registration), optionally up to 3 proof documents (PDF, JPG, PNG, 5 MB each), and the e-mail and password of the company account | Choose the role, search the company in the list (name or ID), enter name, e-mail and password |
| Can sign in | Only after the **administrator approves** the company | Only after the **company account of the company approves** the user |
| Can do | See and manage **all users of its company** (approve or reject a new registration, switch an account off or on); a contractor also creates the **projects** and appoints third-party inspection companies | The work of its role (deliveries, inspections, ...) |

Rules:

* The list of the user registration has only **approved** companies **with a company account**, and only the companies that fit the role (a contractor works for a contractor, a supplier for a supplier, an inspector for a contractor or for an inspection company). The server checks it again, so a changed form does not help. The 500 suppliers of the given data have no company account, so their people register the company first.
* A new user is **waiting** (`user_account.status = 'PENDING'`) until the company account approves or rejects the registration (menu: Users of my company; the waiting ones are first and the menu shows how many wait). Before, anybody could choose a company in the list and work for it at once (for example inspect and reject its deliveries). A waiting or rejected user cannot sign in, and the login page says why. A rejected registration can still be approved later; an approved user is switched off instead of rejected.
* The company account of a contractor manages the **projects** (menu: Projects): name and retention rate in percent. The name is unique in the company. A project can be deleted only while it has no delivery. A new retention rate is used for the next inspections; the recorded inspections keep the rate that they copied. Without a project the project managers cannot create a delivery, so a new contractor creates its first project here.
* A company that is not approved (waiting or rejected) cannot be used: nobody of it can sign in, and a user that has the page open is sent to the login page at the next click. The login page says why (a rejection shows the reason that the administrator wrote). The same happens to a user that the company account switched off.
* The administrator sees all companies (waiting ones first) and all users, opens the proof documents, approves or rejects a company (a rejected or approved company can be changed later). The administrator does not see any delivery.
* The company list of the administrator shows the ID, name, type, phone, e-mail, address, status, users, documents and the registration date. Filters: status, type and "accounts". The normal view ("With an account") shows the companies that somebody registered for and the waiting ones; the 500 companies of the given data have no account, so they are hidden until the filter is "All companies" (a hint says how many). The filter "Same name as another" and the yellow mark "N more with this name" show companies with the same name: in the given data they are different companies (other ID, phone and address), so they are never merged. On the page of a company the administrator sees a warning with the other companies of the same name before approving.
* A contractor appoints a third-party inspection company (menu: Inspection companies). The inspectors of that company then see and inspect the deliveries of all projects of the contractor; removing the appointment stops it at once. Inspectors who registered for the contractor itself do not need an appointment.
* The proof documents are saved in `website/uploads/` under a random name (the folder is in `.gitignore`). The server checks the first bytes of each file (a text file named `.pdf` is refused) and only the administrator can open a document.
* The company ID is not typed by the user: the server draws a random 8-digit number and draws again if the number exists already (also the 500 suppliers of the given data), so two companies never get the same ID.

## 2.2 Product catalog of the suppliers (menu of a supplier: My products)

* A supplier lists the materials that its company can provide: the material (the same picker as the new delivery form; it shows only the materials that the company does not offer yet), the lowest and the highest price per unit, and optionally the minimum order, the lead time in days and a note.
* The supplier edits the prices, the minimum order, the lead time and the note in the row. The material cannot be changed (a company offers each material only once: delete the product and add the other material).
* **Unlist** takes a product off the catalog for a while (the contractors do not see it); **List again** brings it back. Delete removes it.
* All suppliers and the users of the same company share the catalog of the company; nobody can see or change the products of another company in "My products".
* The catalog is filled at the start from the purchases of the given data (step 4.11 of `database/04_transform_load.sql`): each supplier offers the materials it has sold, with the lowest and highest unit price as the range. The demo suppliers also offer the materials of their sample deliveries (step 6.7b).
* An existing database gets the new table with `database/08_upgrade_supplier_products.sql`.

## 2.3 Find products (the product table: link "All products as a table" in the shop of a contractor)

* The contractor searches the **listed** products of all **approved** suppliers by material, supplier or note, and filters by category. The same material is shown together with the cheapest supplier first, so the suppliers of a material are easy to compare.
* Each row shows the price range per unit, the minimum order, the lead time and the **supplier rating** (the average of all the ratings that contractors gave this supplier, with the number of ratings). Every column can be sorted (for example by rating).
* **Order** opens the new delivery form with the supplier and the material already chosen: the price range, minimum order and lead time are shown, the quantity starts at the minimum order and the unit price at the middle of the range (the contractor changes it to the agreed price). "Choose another supplier or material" goes back to the normal form.
* If the supplier unlisted or deleted the product meanwhile, the form says so and shows the normal supplier and material pickers.
* Later (phase 2) the button "Order" can become "Add to a request for quotation".

## 2.4 Requests for quotation (menu of a contractor: RFQs)

* **New RFQ**: title, project, wanted delivery time slot, last day for the quotations (on or before the delivery day, not in the past) and a note for the suppliers. It is saved as a **DRAFT**.
* On the page of the draft the contractor adds the **materials** with their quantities (the material picker hides the materials that are in the RFQ already; the quantity can be changed in the row) and **invites suppliers**. For each material the page shows how many listed suppliers offer it and their price range; the supplier list shows first the suppliers that offer the most materials of the RFQ in their catalog, then the ones that the company rated best (UC3/UC4), each with "your rating" (the deliveries of the company) and the rating of all contractors.
* **Send** needs at least one material and one supplier, and dates that have not passed. After sending, the RFQ **cannot be changed or deleted** (the server refuses it, also if somebody sends the request by hand); the contractor can only **cancel** it, and it stays in the list.
* A draft can be edited or deleted (with its materials and suppliers, in one transaction).
* The project managers of the same company see and work on the same RFQs; nobody sees the RFQs of another company.
* An existing database gets the new tables with `database/09_upgrade_rfq.sql`. The sample data has one sent RFQ (Concrete and cement for floor 12) for the demo.

## 2.5 Quotations (menu of a supplier: RFQs)

* The supplier sees the RFQs that were **sent** to its company (never the drafts, never the RFQs of other suppliers). The menu shows how many wait for an answer.
* On the page of an RFQ the supplier enters a **unit price for every material** (the form starts with the middle of its own catalog price range and shows that range), a lead time and a note, and sends the quotation. The amount of each line and the total are calculated.
* Until the last day, and as long as the contractor has not decided, the supplier can **change** or **withdraw** (delete) the quotation. After that it is read only, and the page says whether it was accepted.
* The supplier never sees the prices of the other suppliers. The database allows a quotation only for an invited supplier (foreign key to RFQ_SUPPLIER) and only one per supplier and RFQ.
* Sending, changing and withdrawing lock the RFQ row in a transaction, so a quotation cannot change while the contractor accepts one.

## 2.6 Compare the quotations and accept one (contractor, page of a sent RFQ)

* The quotations are shown **side by side**: the unit price of every material, the total, the lead time, the note and the rating of the supplier. The cheapest total is first and marked "Cheapest"; the lowest price of each material is shown in bold green.
* **Accept** (with a confirmation) does everything in one transaction: it creates **one delivery per material** for that supplier (status SCHEDULED, the quantity of the RFQ, the value = quantity × quoted unit price, the wanted time slot of the RFQ), marks the quotation ACCEPTED and the others NOT_CHOSEN, and sets the RFQ to AWARDED. It cannot be undone.
* The new deliveries follow the normal closed loop (supplier status updates, documents, inspection, retention, rating). Their detail page shows the RFQ they came from, and the RFQ page links to them.
* A quotation of a supplier that is not approved any more, or without a price for every material, cannot be accepted; an awarded or cancelled RFQ cannot be awarded again.
* The contractor can accept before the last day (the page says that the suppliers can still answer) or wait until it.

## 2.7 Notifications (the bell in the menu, every user)

* When something happens, the website writes a short notification for the people who must know it, with the page that shows it:

| Event | Who gets a notification |
|---|---|
| A delivery is created (directly or by accepting a quotation), changed or deleted | the users of the supplier |
| The supplier moves a delivery (PREPARING, IN_TRANSIT, DELIVERED) | the project managers of the contractor |
| A delivery arrives (DELIVERED) | the inspectors of the contractor and of its appointed inspection companies |
| A delivery is inspected | the project managers of the contractor and the users of the supplier |
| A delivery is rated | the users of the supplier |
| An RFQ is sent or cancelled | the users of every invited supplier |
| A quotation is sent, changed or withdrawn | the project managers of the contractor |
| An RFQ is awarded | every supplier that answered (accepted, or another quotation was chosen) |
| A user registers | the company account of the company |

* The bell shows the number of new notifications and asks for it again every 30 seconds. On the page Notifications the user opens one (it is marked as read and its page opens), marks all as read, or deletes one or all the read ones. Every user sees only his own notifications.
* The user who caused the event does not get a notification, and switched-off or waiting users get none. Writing a notification never stops the action itself (if it fails, only the log shows it).
* An existing database gets the new table with `database/10_upgrade_notifications.sql`.

## 2.8 Messages (the speech bubble in the menu: contractor, supplier, inspector)

* **Conversation of a delivery:** the project managers of the contractor, the users of the supplier and the inspectors that may inspect it (the contractor's own and those of its appointed inspection companies) read and write in it. It opens from the delivery detail page (contractor), the assigned deliveries (supplier) and the inspection list (inspector).
* **Conversation of an RFQ:** private between the contractor and **one** invited supplier, so the suppliers never see each other's questions. The contractor opens it from the list of invited suppliers of the RFQ, the supplier from the RFQ page ("Ask ..."). A draft RFQ has no conversation.
* The page of a conversation asks for new messages every 10 seconds, so an answer appears without reloading. A user can delete his own messages. The other side gets a notification (the inspectors only when they have written in the conversation).
* "Messages" in the menu lists all the conversations of the user that have messages, the newest first, with the last message.
* Who may read and write is checked in the database at every request; another company gets "Conversation not found". Deleting a SCHEDULED delivery deletes its messages too.
* An existing database gets the new table with `database/11_upgrade_messages.sql`.

## 2.9 Quality documents with the real file

* The supplier uploads the **file** of each quality document (PDF, JPG or PNG, at most 5 MB). The type is checked from the first bytes of the file (a renamed file is refused), the file is kept in `website/uploads` under a random name, and the name that the user sees is the original one (also with Chinese characters).
* A document can be added at any time (for example the 28-day test report after the inspection); until the delivery is inspected the supplier can change its type, **replace the file** or delete it (the old file is removed from the disk).
* The supplier (Quality documents), the contractor (delivery detail page) and the inspectors (inspection list and form) open the file by its link. `routes/files.js` checks in the database that the user may see that delivery; other companies get "Document not found". The file is sent with headers that stop the browser from running anything in it.
* When a document is added, the contractor gets a notification, and the inspectors too when the delivery waits for the inspection.
* Documents of the sample data and of older databases have only a name ("no file"). An existing database gets the new columns with `database/12_upgrade_document_files.sql`.

## 2.10 Smaller improvements

* **Time slots:** a new delivery, or a delivery whose time slot is changed, cannot start in the past ("now" comes from the database).
* **Unit price:** the edit form of a delivery asks for the unit price, like the new delivery form; the value is quantity × unit price in both.
* **Error messages:** the technical text of a database error stays in the log; the user sees a short message (for example "A number is too large").
* **Decline:** a supplier can **decline** a SCHEDULED delivery with a reason (for example "we can deliver on Thursday, not on Tuesday"). The delivery stays SCHEDULED but cannot be moved on; the contractor gets a notification and sees the reason in the list and on the detail page. When the contractor changes the delivery, the supplier is asked again; the supplier can also accept it after all. An existing database gets the two columns with `database/13_upgrade_decline.sql`.
* **My account:** a click on the own name in the menu opens the account page: name, e-mail, role, and **change the password** (the current password is needed; the new one has at least 8 characters).

## 2.11 Company overview (menu of a company account)

* The company account sees **everything its company does**, read only, with totals at the top. The list has search, status filter, sorting and paging like the other lists.

| Company | Totals | List |
|---|---|---|
| Contractor | deliveries not completed, declined by a supplier, ordered value, accepted value, retention kept, RFQs waiting for quotations | every delivery of every project (filter by project): supplier, value, status, inspection and retention, rating, who ordered it |
| Supplier | deliveries to prepare or bring, value of completed deliveries, average rating, quotations sent / accepted, listed products | every delivery that the contractors ordered from the company |
| Inspection company | deliveries waiting for an inspection, inspections recorded, rejected deliveries, contractors served | every inspection of its inspectors |

* Every query is limited to the company of the company account; another company sees nothing of it.

## 2.12 Security and everyday use

* **Cookie secret:** the login cookie is signed with a secret. Whoever knows it can make a cookie for any user, also for the administrator, so the website never uses the example of `config.example.js` (it is on GitHub): when `cookieSecret` in `config.js` is empty, shorter than 32 characters or the old example, the website makes a random secret once and keeps it in `website/.cookie-secret` (not in Git). Nothing has to be done by hand; everybody signs in again once.
* **Wrong passwords:** after 5 wrong passwords for the same e-mail within 15 minutes, the sign in of that e-mail is locked for 15 minutes (and after 100 from the same address). The page says how long.
* **Taiwan time:** every database connection uses Taiwan time (`SET time_zone = '+08:00'`), also when the MySQL container runs on UTC. So the times that the pages show, "the time slot must be in the future" and "the last day for the quotations" are right.
* **Staying signed in:** the login lasts 1 hour after the last click (it is renewed while the user works; the automatic refresh of the bell and of the messages does not count). When a password is changed, every other computer where the old password was used is signed out.
* **Forgotten password:** the company account gives a user of its company a **temporary password** (key button in "Users of my company"); the administrator does the same for a company account (company page). It is shown only once. After the sign in with it the user goes to "My account", and every page reminds him to choose his own password. An existing database gets the column with `database/14_upgrade_password_reset.sql`.
* **Transactions:** recording or deleting an inspection or a rating and the new status of the delivery are saved together (one transaction), never only one of them.
* **Phone:** the supplier's assigned deliveries have their buttons in the first column (no sideways scrolling to "Mark delivered"), the bell and the messages are next to the menu button, and the quotation form shows the catalog price under the material.

## 2.13 History and times of a delivery

* Every step and every change of a delivery is recorded with its **time and user** (table `delivery_event`): created (also by an accepted quotation), changed, declined and accepted again, prepared, on the way, delivered, inspected (and changed or deleted), completed and rated (and changed or deleted). It is written in the same transaction as the change itself.
* The contractor's **delivery detail page** shows the time under each step of the progress line, a **History** list (time, step, person, company, note such as the quantities or the score), and whether the delivery arrived **on time**, early or late (the last arrival compared with the time slot, for example "Late by 50 min").
* The supplier's **My rating and history** shows how many of its deliveries arrived on time.
* The sample data has a history for every sample delivery (counted from its time slot; delivery #2 arrived late). An existing database gets the table and an approximate history of its deliveries with `database/15_upgrade_delivery_history.sql`.

## 2.14 Shop: the home page of a contractor (menu: Home)

* After the sign in, a contractor project manager starts in the **shop** (`/shop`), made like an online store; the Home link shows it too. It is the only entry of the contractor for products: the product table (Find products, section 2.3) is linked from the shop, for sorting by price, rating, lead time or minimum order.
* A big **search box** (material name or ID, or the name of a supplier: its materials are shown), the **categories as tiles** with the number of materials that can be bought in each one, and the **popular materials as cards**: the most bought first (the purchases of the given data plus the deliveries in SiteProof). Each card shows the lowest price per unit and how many suppliers offer the material. 12 cards per page.
* The **page of a material** (`/shop/materials/<ID>`) shows every approved supplier that lists it, as cards with the price range, lead time, minimum order and rating; the cheapest is marked "Lowest price". **Order** opens the new delivery form with that supplier and material (as in Find products). "Paid before" shows the average unit price of the purchases of the given data, as a hint.
* On the right: **My open deliveries** of the company (not completed yet, the nearest time slot first), and links to a new RFQ and to the product table (Find products).
* Only listed products of approved suppliers are shown. No database change.

## 2.15 Seller center and the storefront view of My products (menu of a supplier: Home and My products)

* After the sign in, a supplier starts in the **seller center** (`/seller`); the Home link shows it too.
* Four cards with what needs to be done, each a link to the page where it is done: **RFQs to answer** (and when the first one closes), deliveries **to ship today or tomorrow** (and how many are open in all), deliveries **without a quality document** (on the way or delivered) and deliveries **declined** by the supplier.
* The RFQs to answer and the next deliveries (the nearest first); **My performance** (average rating, on time, completed; the same numbers as My rating and history, `lib/supplierStats.js`); **My products** (listed, unlisted, the most ordered) and the **latest ratings**.
* **My products** has two views: **Table** (to add, edit and unlist products) and **As contractors see them** (`/products?view=shop`), the listed products as cards, like the contractors see them in the shop, with the **place of the price** among the approved suppliers of the same material ("Lowest price of 4 suppliers", "Price place 2 of 3 suppliers", "Only supplier of this material").
* Every number is limited to the company of the user. Read only, no database change.

## 2.16 Supplier ratings (menu of a contractor: Supplier ratings)

* One row for each supplier that delivered to a project of the company: the number of deliveries, the average rating that the company gave, the average rating of all contractors, the share of the delivered value that was accepted at the inspection (delivery value x accepted / ordered quantity, only inspected deliveries) and the last delivery. Search by name or company ID and sorting like the other lists; the best rated first.
* A click on a supplier opens its page: the cards over all contractors (average, on time, completed, the scores; `lib/supplierStats.js`, the same numbers that the supplier sees) and the deliveries of the company with this supplier, with a link to each delivery.
* Every row is limited to the projects of the company of the user. Read only, no database change.
* The same ratings help when the contractor invites suppliers to an RFQ: the invite list shows them beside each supplier and puts the best rated first (section 2.4).

## 2.17 Language (EN / 中文 at the top of every page)

* The texts are in `locales/en.json` and `locales/zh-TW.json`; templates use `{{t "key"}}`, routes use `req.t('key')`. The choice is kept in the cookie `lang` (English by default). A text without a translation is shown in English.
* Every page is translated, also the notifications, the system notes of the delivery history and the hidden texts for screen readers. The terms follow `locales/GLOSSARY.md`.
* `tests/i18n.test.js` checks that both files have the same keys and placeholders and that every key used in a template or a route exists.
* Chinese gets its own line height (1.7) and letter spacing in `public/site.css`.

## 2.18 Intro page (Home of a visitor who is not signed in)

* `views/intro.hbs`, shown by `/` when nobody is signed in. From the top: the big logo, the heading and the links to register and sign in, a screenshot of a completed delivery; the demo accounts (only in demo mode, see section 2); **Why SiteProof** (three problems with a photo each); the **six steps** of the closed loop in the colors of the roles; what each **role** does, with a screenshot; and a last call to register.
* The screenshots are in `public/images/intro/`, one per language (`hero-en.webp`, `hero-zh-TW.webp`, ...); a click opens the picture at full size in a new tab.
* The photos are in `public/images/photos/` (WebP, made with an AI image generator); the original PNGs stay outside git (`photo/` is in `.gitignore`). Where photos may be used is written in `DESIGN.md` (section Imagery): only on the intro page, the sign in and registration pages and the shop categories, never on the pages where the work is done.
* No database change.

## 3. Folders

```
website/
├── app.js                 starts the server: template engine, middleware, database pool, wildcard route, routers
├── config.example.js      database and cookie settings (copy to config.js)
├── routes/
│   ├── auth.js            UC1  sign in / sign out (and the message when the account is switched off or the company is not approved)
│   ├── register.js        registration: company account (with proof documents) and user account (company list with search)
│   ├── companyOrders.js   company account: overview of all the orders of the company with totals (read only)
│   ├── company.js         company account: users of the company (approve / reject a registration, switch off / on) and the appointment of inspection companies
│   ├── projects.js        company account of a contractor: create, list, edit, delete the projects (name, retention rate)
│   ├── admin.js           administrator: all companies, approve / reject, proof documents, users and products of a company
│   ├── adminUsers.js      administrator: all users with their company
│   ├── adminProducts.js   administrator: the products of all suppliers, or of one supplier (link on its company page), also unlisted ones (read only)
│   ├── adminDocuments.js  administrator: opens a proof document (a normal link, mounted before the wildcard route)
│   ├── deliveries.js      UC2, UC3  contractor: create, list, edit, delete delivery records, and the detail page of one delivery   <-- first CRUD
│   ├── shop.js            contractor: the shop (home page): search, categories, popular materials, open deliveries, and the page of one material with its suppliers (read only)
│   ├── catalog.js         contractor: "Find products": search the listed products of the approved suppliers; "Order" opens the new delivery form
│   ├── rfqs.js            contractor: requests for quotation: create, list, edit, delete (only drafts), materials, invited suppliers, send, cancel; compare the quotations and accept one (creates the deliveries)
│   ├── inspections.js     UC8-UC10  inspector: see the supplier's quality documents, record received / accepted quantity (accepted value and retention are calculated)
│   ├── ratings.js         UC4  contractor: complete an inspected delivery and rate the supplier (1-5)
│   ├── suppliers.js       UC3  contractor: "Supplier ratings": the suppliers of the company's projects with the company's rating, the rating of all contractors and the accepted value; the detail of one supplier (read only)
│   ├── assigned.js        UC5  supplier: list the assigned deliveries and move each one forward (PREPARING, IN_TRANSIT, DELIVERED), or decline a SCHEDULED one
│   ├── history.js         UC7  supplier: own average rating, score distribution and delivery history (read only)
│   ├── seller.js          supplier: the seller center (home page): work to do, performance, products, latest ratings (read only)
│   ├── documents.js       UC6  supplier: upload quality documents (the file) at any time; edit (also replace the file) or delete them until the delivery is inspected
│   ├── files.js           opens the file of a quality document for the supplier, the contractor and the inspectors of that delivery (a normal link)
│   ├── products.js        supplier: the product catalog of the company ("My products"): add, list, edit, unlist / list again, delete
│   ├── quotations.js      supplier: the RFQs sent to the company; send, change, withdraw a quotation until the last day
│   ├── account.js         every user: own account and change the password
│   ├── messages.js        contractor, supplier, inspector: conversations of the deliveries and private RFQ conversations (write, read, delete own)
│   └── notifications.js   every user: own notifications (list, open, mark all as read, delete), and the number for the bell
├── lib/
│   ├── auth.js            loadUser (who is logged in; asks the database at every request whether the account and its company are still allowed), requireRole('...'), role names, start page of each role
│   ├── upload.js          proof documents: receive (multer), check the first bytes, save under a random name, read
│   ├── respond.js         fail(res, message): error message in the toast, without changing the page
│   ├── listing.js         readList(): search, status filter, sorting and paging of a list (used by all the list pages)
│   ├── secret.js          the cookie secret: never the public example; a random one in website/.cookie-secret when needed
│   ├── loginLimit.js      locks the sign in of an e-mail after 5 wrong passwords (15 minutes)
│   ├── password.js        temporary password for a forgotten password
│   ├── events.js          the history of a delivery: record() a step or a change with its user (delivery_event)
│   ├── transaction.js     inTransaction(): several statements saved together or not at all
│   ├── i18n.js            the two languages: req.t(), the {{t}} and {{statusLabel}} helpers, the cookie "lang" (texts in locales/)
│   ├── supplierStats.js   summary(): average rating, completed and on-time deliveries of a supplier (My rating and history, seller center, Supplier ratings)
│   ├── notify.js          writes the notifications for the routes (to the users of a company with one role, or to the inspectors of a contractor)
│   └── materials.js       findMaterials(): the material picker (category buttons + search box) of the new delivery form and of "My products"
├── views/
│   ├── index.hbs          the only full page: header, navbar, div#toast, main#main, footer
│   ├── navbar.hbs, home.hbs, login.hbs, toast.hbs
│   ├── list/              the parts that every list shares: controls.hbs (search box and status filter), th.hbs (sortable column header), pager.hbs
│   └── deliveries/, inspections/, ratings/, assigned/, history/, documents/, register/, company/, admin/     one folder for each route (index, row, rowToast, new/form, edit)
├── locales/              en.json and zh-TW.json (the texts of the interface) and GLOSSARY.md (the terms used in Chinese)
├── tests/                the automated tests (see "Automated tests" below)
├── scripts/create-admin.js   creates a website administrator in the database
├── uploads/               the proof documents of the companies (not in Git)
└── public/                our own CSS / JS / images
```

## 4. How to add the next function (the 3 steps of the laboratory)

1. **Front-end:** put an element with an HTMX attribute (`hx-get`, `hx-post`, `hx-put`, `hx-delete`) in a template in `views/<feature>/`.
2. **Back-end:** create `routes/<feature>.js`, mount it in `app.js` with `requireRole('<ROLE>')`, and add the link in `views/navbar.hbs`.
3. **Response:** render a small template (a `<tr>`, a form, or `toast`) that HTMX puts in the target.

Rules used in `routes/deliveries.js` (copy them in the other routes):

* every query is limited to the company of the logged-in user (`req.user.orgId`), so a user cannot read or change the data of another company by changing the id in the URL;
* an action that the business rules do not allow is checked in SQL (`AND d.status = 'SCHEDULED'`) and answered with `fail(res, 'message', status)`;
* a delete button that answers only with a message uses `hx-swap="delete"`: HTMX 4 does not swap an empty response that comes with a `<hx-partial>`, so with `outerHTML` the row would stay on the screen.

### How a list page works (search, filter, sort, paging)

Each list route defines a small `LIST` object (the columns to search, the allowed statuses, the sortable columns) and calls `readList(...)` from `lib/listing.js`. The user can only choose one of the listed sort keys, so no text of the user reaches the SQL.
In the template, the search form, the column headers and the pager are the shared partials in `views/list/`. They ask for the same page with `?q=&status=&sort=&dir=&page=`; HTMX takes only `<div id="list">` out of the answer (`hx-select`) and updates the address (`hx-push-url`), so reload, back button and links work. The search box is outside `#list`, so the cursor stays in it while the list changes.
To add the same to a new list: copy `LIST` and the `index.hbs` structure of `routes/inspections.js`.

## 5. Git

Each member works in his own branch (for example `feature/delivery-crud`). After each finished function: `git add`, `git commit -m "Add ..."`, `git push`, and a pull request to `main`.

## Accessibility and keyboard use

- Every page has one `<h1>` (the page title); tables have a hidden `<caption>` and `scope="col"` headers; sortable headers use `aria-sort`; the pager marks the current page with `aria-current`.
- Row actions (edit, delete, inspect, ...) are real `<button>` elements with a name such as "Delete delivery #8", so Tab, Enter and Space work. Icons are hidden from screen readers (`aria-hidden`).
- Every form field has a `<label for>`; ids in inline forms contain the row number (`quantity-8`) so they stay unique. The first field of an inline form has `autofocus`.
- The first Tab on every page shows a "Skip to the main content" link.
- `public/a11y.js` moves the focus after HTMX changes the page (HTMX does not do it like a normal page load): to the page title after a menu click, back to the same row after a form is saved or cancelled, to the same column header after sorting, to the list after a page number click. A hidden `role="status"` message tells screen readers how many results a list has after a search.
- `public/site.css`: darker star colour (contrast), clear focus frame.
- Check: axe-core (WCAG 2.x A/AA rules) on all pages of the three roles, including the open inline forms: 0 violations.
- Phone: every page works at 390 px wide without sideways scrolling; buttons, page numbers and form fields are at least 44 px high.
- Contrast: the colors of `public/site.css` reach WCAG AA on the light grey page and on the white panels (for example the grey outline buttons use `#5c636a`, see `DESIGN.md`).
- Check on 2026-12-09: a design audit of all 26 pages (5 roles and the pages without sign in) at 1280 px and 390 px, and 11 pages in Chinese: no open issue.

## Automated tests

The tests use `node:test` and `node:assert` (built into Node.js, as in the testing laboratory), so nothing more has to be installed. Run them in the container:

```
cd /app
npm test
```

| File | What it tests | Needs MySQL |
|---|---|---|
| `tests/loginLimit.test.js` | Limit for wrong passwords: 5 per e-mail, 100 per IP address, lock of 15 minutes (state transitions with a mocked clock) | no |
| `tests/upload.test.js` | Real type of an uploaded file (PDF, JPG, PNG), clean file names, stored names (equivalence partitioning, boundary values) | no |
| `tests/auth.test.js` | Role check and login cookie: every reason why an account may not be used any more (fake database) | no |
| `tests/listing.test.js` | Search, filter, sorting and paging: the text of the user never reaches the SQL text (SQL injection), plus a fuzz test | no |
| `tests/adminProducts.test.js` | The administrator sees the products of all suppliers and, on the page of a supplier, the products of that supplier (also unlisted, also of suppliers that wait for the approval), the filters work, the page is read only, other roles get 403 | yes |
| `tests/shop.test.js` | The shop of the contractor: only listed products of approved suppliers, the most bought first, categories, search (also `%` and strange addresses), pages of 12 (boundary values), the page of a material with the cheapest offer first and Order, the open deliveries of the own company only, other roles get 403 | yes |
| `tests/seller.test.js` | The seller center of a supplier: the cards count only the work of the own company (RFQs not answered yet, deliveries to ship soon, without a document, declined), the next deliveries, the performance (the same numbers as My rating and history), the products and ratings, the storefront view of My products with the place of the price; other roles get 403 | yes |
| `tests/suppliers.test.js` | Supplier ratings of the contractor: only the suppliers of the own projects, the company's rating, the rating of all contractors and the accepted value; search, sorting, the detail of a supplier, and what must be refused (other roles, a company that is not a supplier); the RFQ invite list puts the suppliers that the company rated best first | yes |
| `tests/i18n.test.js` | The two languages: both translation files have the same keys and placeholders, every key used in a template or a route exists, every status code has a name; the switch EN / 中文 keeps the page and only accepts a path of the website | for the language switch |
| `tests/nextStep.test.js` | The "next step" at the top of the delivery page: only information before the delivery leaves, a warning with a message to the supplier when it is on the way or on site without a quality document (one document is enough), complete and rate after the inspection, nothing when the loop is closed or declined | no |
| `tests/breakable.test.js` | `lib/breakable.js`: an e-mail may wrap only after the @ and before each dot, the text is escaped first, empty values give an empty string | no |
| `tests/closedLoop.test.js` | The whole closed loop through the real routes: create, status steps, document upload, inspection with retention, rating, history, notifications; and what must be refused at each step | yes |
| `tests/registration.test.js` | Demo steps 1 to 4: a supplier company registers with a proof document, the administrator approves (or rejects with a reason), a person registers for the company and its company account approves, the new supplier lists, unlists and lists again a product that contractors find; and what must be refused at each step (wrong values, wrong role or company type, another company) | yes |
| `tests/views.test.js` | The templates: every element that updates itself on a timer (the bell, the messages of a conversation) has its own loading mark and replaces only itself (otherwise the navbar could disappear) | no |
| `tests/rfq.test.js` | Demo steps 5 to 7: draft RFQ with materials and invited suppliers, send, quotations (send, change, withdraw), comparison (cheapest first), acceptance that creates one SCHEDULED delivery per material, notifications; cancel, the last day for the quotations (boundary), delete of a draft; and what must be refused at each step | yes |

The tests that need MySQL use their own database **`siteproof_test`**, made again from `database/01_schema.sql` at every run, so the data of the website are never changed. The database user of `config.js` needs the right to create it (once, as root in the MySQL container):

```sql
GRANT ALL ON siteproof_test.* TO 'siteproof'@'172.17.%';
```

The container of section 1 only has the website folder (`/app`), so the system test cannot see `database/01_schema.sql`. Copy it once into the container (it stays there until the container is deleted); run these in the repository folder:

```
docker exec SiteProof mkdir -p /database
docker cp database\01_schema.sql SiteProof:/database/
```

Or set `SCHEMA_FILE` to the path of the file. Copy it again after `01_schema.sql` changes.

Without `config.js`, without MySQL or without `01_schema.sql` these tests are skipped (with the reason) and the others still run.
