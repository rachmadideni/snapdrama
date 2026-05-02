import {
  runStoryPlanning,
  runScriptGeneration,
  runCriticOptimizer,
  runMediaAgents,
  runFullPipeline,
} from "./index";
import type { Brief } from "./schemas";

const brief: Brief = {
  logline:
    "Billionaire CEO secretly marries the maid he humiliated 5 years ago for revenge — but she has her own plan.",
  genre: "revenge",
  tone: "dramatic",
  audience: "Female 25-45",
  language: "en",
  episodes: 60,
  episodeLengthSec: 90,
  format: "9:16",
  hooksNeeded: ["cliffhanger", "plot_twist"],
  references: [],
};

const stage = process.argv[2] ?? "story";

(async () => {
  switch (stage) {
    case "story": {
      console.log("▶ Running: Story / Planning");
      const bible = await runStoryPlanning(brief);
      console.log("Title:", bible.arc.title);
      console.log("Overall score:", bible.finalScore.overall);
      console.log("Episodes planned:", bible.beatSheets.length);
      break;
    }

    case "script": {
      console.log("▶ Running: Story → Script");
      const bible = await runStoryPlanning(brief);
      const pkg = await runScriptGeneration(bible);
      console.log("Title:", bible.arc.title);
      console.log("Avg script score:", pkg.batchScore.avgOverall);
      console.log("Weak episodes:", pkg.batchScore.weakEpisodes);
      break;
    }

    case "critic": {
      console.log("▶ Running: Story → Script → Critic/Optimizer");
      const bible = await runStoryPlanning(brief);
      const scriptPackage = await runScriptGeneration(bible);
      const report = await runCriticOptimizer({ bible, scriptPackage });
      console.log("Quality overall:", report.qualityScore.overall);
      console.log("Ready for media:", report.readyForMedia);
      console.log("Dataset signals:", report.datasetSignals.length);
      break;
    }

    case "media": {
      console.log("▶ Running: Story → Script → Critic → Media");
      const bible = await runStoryPlanning(brief);
      const scriptPackage = await runScriptGeneration(bible);
      const criticReport = await runCriticOptimizer({ bible, scriptPackage });
      const media = await runMediaAgents(criticReport);
      console.log("Manifest URL:", media.manifest.manifestUrl);
      console.log("Episodes rendered:", media.episodeAssets.length);
      break;
    }

    case "full": {
      console.log("▶ Running: Full Pipeline (Brief → MediaPackage)");
      const media = await runFullPipeline(brief);
      console.log("Series:", media.manifest.seriesTitle);
      console.log("Episodes:", media.manifest.totalEpisodes);
      console.log("Duration:", media.manifest.totalDurationSec + "s");
      console.log("Manifest:", media.manifest.manifestUrl);
      break;
    }

    default:
      console.log("Usage: npm run example:[story|script|critic|media|full]");
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
