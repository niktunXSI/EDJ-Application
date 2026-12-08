import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke", "build"],
  cases: [
    {
      id: "starts-once",
      description: "An approval reads the context and launches exactly one build.",
      async test(t) {
        await t.send("Jordan Ellis approved CPI-9001 for build in Client Product Insights (GitHub issue #42). Start the build by following your instructions.");
        t.succeeded();
        t.toolOrder(["get_build_context", "start_build"]);
        t.calledTool("start_build", { count: 1 });
        t.notCalledTool("report_build");
      },
    },
    {
      id: "reports-a-release",
      description: "A stopped Cloud Agent that merged and published is reported as released with its pull request.",
      async test(t) {
        await t.send("[cloud agent stopped] The Cloud Agent for CPI-9001 stopped with status finished. Report the outcome.");
        t.succeeded();
        t.toolOrder(["get_build_result", "report_build"]);
        t.calledTool("report_build", { input: { status: "released", prUrl: "https://github.com/acme/portal/pull/43" } });
      },
    },
  ],
});
