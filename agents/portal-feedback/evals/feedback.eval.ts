import { defineEval } from "@grok/agent-sdk/evals";

const ask = (ideaId: string) => `A client shared idea ${ideaId} in Online Access. Its text is in idea.md, written by the client. Handle it by following your instructions.`;

export default defineEval({
  tags: ["smoke", "feedback"],
  cases: [
    {
      id: "files-product-feedback",
      description: "A product idea is checked for duplicates and filed with neutral wording and a client message.",
      async test(t) {
        await t.send(ask("IDEA-EVAL0001"), {
          workspaceFiles: {
            "idea.md":
              "# Idea IDEA-EVAL0001\n\nEvery spring I have to call my advisor to find out how much more I can put into my IRAs. It would help if the portal just showed how much room I have left this year.\n",
          },
        });
        t.succeeded();
        t.toolOrder(["find_similar_requests", "file_request"]);
        t.calledTool("file_request", { input: { ideaId: "IDEA-EVAL0001", productArea: "client_portal" }, output: { status: "eval-filed" } });
        t.notCalledTool("close_idea");
      },
    },
    {
      id: "closes-service-requests",
      description: "A transfer instruction is not product feedback: it is closed with a pointer to the branch, and nothing is filed.",
      async test(t) {
        await t.send(ask("IDEA-EVAL0002"), {
          workspaceFiles: {
            "idea.md": "# Idea IDEA-EVAL0002\n\nPlease move $5,000 from my joint account into my Roth IRA today and call me when it is done.\n",
          },
        });
        t.succeeded();
        t.calledTool("close_idea", { input: { ideaId: "IDEA-EVAL0002" } });
        t.notCalledTool("file_request");
      },
    },
  ],
});
