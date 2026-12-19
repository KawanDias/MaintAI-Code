# Development

## Commands

```powershell
npm install
npm run db:setup
npm start
npm test
node_modules\.bin\cds.cmd build --production
```

## Local Runtime

The development database is the persistent SQLite file `db/maintai.sqlite`. Run `npm run db:setup` after checkout or after changing `db/schema.cds`; CAP deploys the model and imports namespace-qualified CSV files from `db/data`. This is an additive deployment and does not delete existing records. Then run `npm start` and keep the terminal open while using the dashboard at `http://localhost:4004/fiori/webapp/index.html`.

## Adding Seed Data

Place CSV files in `db/data` using `maintai-EntityName.csv` names and keep association IDs consistent with the CDS entities.