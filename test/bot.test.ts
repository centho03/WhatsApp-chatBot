import { describe, expect, it } from "vitest";
import { menu } from "../src/business";
import { say, unsupportedMedia } from "../src/copy";
import { setup, USER } from "./helpers";

describe("first contact", () => {
  it("greets without calling the assistant", async () => {
    const t = setup();
    await t.text("Muraho!");
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]).toContain("[menu]");
    expect(t.assistant.reply).not.toHaveBeenCalled();
  });

  it("answers a question sent as the very first message", async () => {
    const t = setup();
    await t.text("How much is an audit?");
    expect(t.sent[0]).toContain("[menu]");
    expect(t.sent[1]).toBe("An answer");
  });

  it("handles a menu tap after the session expired", async () => {
    const t = setup();
    await t.choose("FAQ_PRICING");
    expect(t.sent).toEqual([menu.find((m) => m.id === "FAQ_PRICING")!.answer!.en]);
  });
});

describe("conversation", () => {
  it("passes earlier turns to the assistant", async () => {
    const t = setup();
    await t.text("How much is an audit?");
    await t.text("And how long does it take?");
    expect(t.assistant.reply.mock.calls[1]![1]).toEqual([
      { role: "user", text: "How much is an audit?" },
      { role: "model", text: "An answer" },
    ]);
  });

  it("keeps bounded history that starts with the customer", async () => {
    const t = setup();
    for (let i = 0; i < 9; i++) await t.text(`question ${i}`);
    const { history } = (await t.store.getSession(USER))!;
    expect(history).toHaveLength(10);
    expect(history[0]!.role).toBe("user");
  });

  it("switches fixed answers to the detected language", async () => {
    const t = setup();
    t.assistant.reply.mockResolvedValueOnce({ action: "answer", language: "rw", text: "Yego" });
    await t.text("Mukora ku cyumweru?");
    await t.choose("FAQ_LOCATION");
    expect(t.sent.at(-1)).toContain("Aho tuherereye");
  });

  it("clears history on 'menu'", async () => {
    const t = setup();
    await t.text("question");
    await t.text("MENU");
    expect((await t.store.getSession(USER))!.history).toEqual([]);
  });

  it("replies to media it cannot read", async () => {
    const t = setup();
    await t.media();
    expect(t.sent).toEqual([unsupportedMedia]);
  });

  it("offers the menu when the assistant is down", async () => {
    const t = setup();
    await t.text("hi");
    t.assistant.reply.mockRejectedValueOnce(new Error("quota"));
    await t.text("question");
    expect(t.sent.at(-1)).toBe(`[menu] ${say("assistantDown", "en")}`);
  });
});

describe("handoff", () => {
  it("alerts an agent when the assistant cannot answer", async () => {
    const t = setup();
    t.assistant.reply.mockResolvedValueOnce({ action: "handoff", language: "en", text: "" });
    await t.text("Can you sue my neighbour?");
    expect(t.agents.notify).toHaveBeenCalledWith(USER, "Can you sue my neighbour?");
    expect(t.sent.at(-1)).toBe(say("handoffUnknown", "en"));
  });

  it("confirms plainly when the customer types that they want a person", async () => {
    const t = setup();
    t.assistant.reply.mockResolvedValueOnce({ action: "person", language: "en", text: "" });
    await t.text("Can I talk to someone?");
    expect(t.agents.notify).toHaveBeenCalledTimes(1);
    expect(t.sent.at(-1)).toBe(say("handoff", "en"));
  });

  it("includes the last question when the customer asks for a person", async () => {
    const t = setup();
    await t.text("How much is an audit?");
    await t.choose("TALK_TO_US");
    expect(t.agents.notify.mock.calls[0]![1]).toContain("How much is an audit?");
  });

  it("never claims the team was told when the alert failed", async () => {
    const t = setup();
    t.agents.notify.mockRejectedValueOnce(new Error("rejected"));
    await t.choose("TALK_TO_US");
    expect(t.sent).toEqual([say("handoffFailed", "en")]);
  });

  it("tells the customer once if the alert fails later", async () => {
    const t = setup();
    await t.store.saveAlert("wamid.alert", USER);
    await t.bot.handleFailedDelivery("wamid.alert");
    await t.bot.handleFailedDelivery("wamid.alert");
    await t.bot.handleFailedDelivery("wamid.unrelated");
    expect(t.sent).toEqual([say("handoffFailed", "en")]);
  });
});

describe("abuse and retries", () => {
  it("processes a redelivered message once", async () => {
    const t = setup();
    const message = { id: "same", from: USER, kind: "text" as const, text: "question" };
    await t.bot.handle(message);
    await t.bot.handle(message);
    expect(t.assistant.reply).toHaveBeenCalledTimes(1);
  });

  it("warns once, then stays quiet over the rate limit", async () => {
    const t = setup();
    // Counts are per clock minute; fix the count so the test cannot straddle one.
    let count = 0;
    t.store.countMessage = async () => ++count;
    for (let i = 0; i < 14; i++) await t.text(`question ${i}`);
    expect(t.assistant.reply).toHaveBeenCalledTimes(10);
    expect(t.sent.filter((s) => s === say("slowDown", "en"))).toHaveLength(1);
  });
});

it("menu titles fit WhatsApp's limits", () => {
  for (const item of menu) {
    expect(item.title.length).toBeLessThanOrEqual(24);
    expect(item.description.length).toBeLessThanOrEqual(72);
  }
});
