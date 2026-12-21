import { render } from "preact";
import "@fontsource/pacifico/latin-400.css";
import "@fontsource/alfa-slab-one/latin-400.css";
import "@fontsource/special-elite/latin-400.css";
import "@fontsource/zilla-slab/latin-400.css";
import "@fontsource/zilla-slab/latin-600.css";
import "@fontsource/righteous/latin-400.css";
import "@fontsource/josefin-sans/latin-400.css";
import "@fontsource/josefin-sans/latin-600.css";
import "@fontsource/orbitron/latin-600.css";
import "@fontsource/share-tech/latin-400.css";
import "@fontsource/vt323/latin-400.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/exo-2/latin-400.css";
import "@fontsource/exo-2/latin-600.css";
import "./app/styles.css";
import { App } from "./app/ui/App";
import { initStore } from "./app/store";

// ?record=1: the game is filmed for a promo video (record/record.ts). Everyone else gets the game.
const params = new URLSearchParams(location.search);
if (params.get("record") === "1") void import("./record/record").then((r) => r.record(params));
else {
  initStore();
  render(<App />, document.getElementById("app")!);
}
// The logo index.html shows while the code loads.
document.getElementById("splash")?.remove();
