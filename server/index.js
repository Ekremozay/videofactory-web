import { createApp } from "./createApp.js";

const PORT = Number(process.env.PORT || 3001);
const app = createApp();

app.listen(PORT, () => {
  console.log(`VideoFactory server listening on http://localhost:${PORT}`);
});
