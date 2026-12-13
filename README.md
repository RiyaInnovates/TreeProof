# TreeProof

TreeProof is a full-stack tree survival tracking and accountability web application built with **HTML5, CSS3, Vanilla JavaScript, Node.js, Express.js**, and **JSON file persistence**.

## Features

* **Tree Registration & Batch Entry:** Register individual trees or multi-tree plantation batches with sequential IDs, defaulting new registrations to **Alive** (`reported_alive`).


* **7-Column Dashboard:** View and filter records across **Organization, Tree ID, Species, Location, Planted Date, Status, and Action**, with consecutive batch grouping (e.g., `TP-0008 – TP-0066 (59)`) and a **View** modal for batch IDs.


* **KPI Summary:** Track total registered trees, alive count, needs attention, overdue verifications, dead count, and survival rate.


* **Tree Profile & Updates:** Inspect individual tree records, observation timelines, and navigate to `update.html` to log status updates.

## Project Structure

```text
treeproof/
├── data/
│   └── trees.json
├── public/
│   ├── css/
│   │   └── styles.css
│   ├── js/
│   │   ├── api.js
│   │   ├── nav.js
│   │   ├── landing.js
│   │   ├── register.js
│   │   ├── dashboard.js
│   │   └── tree.js
│   ├── index.html
│   ├── register.html
│   ├── dashboard.html
│   ├── tree.html
│   └── update.html
├── src/
│   ├── controllers/
│   │   └── treeController.js
│   ├── middleware/
│   │   └── security.js
│   ├── repositories/
│   │   └── treeRepository.js
│   ├── routes/
│   │   └── treeRoutes.js
│   └── services/
│       └── treeService.js
├── .env
├── .gitignore
├── package.json
└── server.js

```

## Getting Started

1. **Install dependencies:**
```bash
npm install

```


2. **Configure environment variables:**
Create or update `.env` in the project root:
```env
PORT=3000
NODE_ENV=development

```


3. **Start the server:**
```bash
npm start
```[cite: 4]


```


4. **Open in browser:**
Visit `http://localhost:3000` (or the port configured in `.env`).