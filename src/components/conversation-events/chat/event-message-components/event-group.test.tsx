import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EventGroup } from "./event-group";
import type { OpenHandsEvent } from "#/types/agent-server/core";

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));

const userMessage = (id: string) =>
  ({
    id,
    timestamp: "2026-12-03T10:00:00Z",
    source: "user",
    kind: "MessageEvent",
    llm_message: { role: "user", content: [{ type: "text", text: "Run it" }] },
  }) as unknown as OpenHandsEvent;

const bashAction = (id: string) =>
  ({
    id,
    timestamp: "2026-12-03T10:00:02Z",
    source: "agent",
    tool_name: "execute_bash",
    tool_call_id: id,
    kind: "ActionEvent",
    action: { kind: "ExecuteBashAction", command: "git status" },
  }) as unknown as OpenHandsEvent;

const bashObservation = (id: string, actionId: string) =>
  ({
    id,
    timestamp: "2026-12-03T10:00:03Z",
    source: "environment",
    tool_name: "execute_bash",
    tool_call_id: actionId,
    action_id: actionId,
    kind: "ObservationEvent",
    observation: { kind: "ExecuteBashObservation", output: "clean" },
  }) as unknown as OpenHandsEvent;

const acpToolCall = (toolCallId: string, status: "pending" | "in_progress") =>
  ({
    id: `acp-${toolCallId}`,
    timestamp: "2026-12-03T10:00:02Z",
    source: "agent",
    tool_call_id: toolCallId,
    kind: "ACPToolCallEvent",
    status,
  }) as unknown as OpenHandsEvent;

const agentError = (id: string, toolCallId: string) =>
  ({
    id,
    timestamp: "2026-12-03T10:00:04Z",
    source: "agent",
    tool_name: "execute_bash",
    tool_call_id: toolCallId,
    kind: "AgentErrorEvent",
    error: "Invalid tool call",
  }) as unknown as OpenHandsEvent;

const rejectedAction = (id: string) =>
  ({
    ...(bashAction(id) as object),
    is_user_rejected: true,
  }) as unknown as OpenHandsEvent;

const renderLiveGroup = (history: OpenHandsEvent[], events = history) =>
  render(
    <EventGroup events={events} allEvents={history} isLive>
      <div />
    </EventGroup>,
  );

describe("EventGroup live status", () => {
  it("spins while a tool call is in flight", () => {
    renderLiveGroup([userMessage("u1"), acpToolCall("c1", "in_progress")]);

    expect(screen.getByTestId("spinner-icon")).toBeInTheDocument();
    expect(screen.getByTestId("event-group-toggle")).toBeInTheDocument();
  });

  it("settles on the past step once the turn's tool call resolved", () => {
    // The live title replaces the summary, so a spinning spinner here would
    // keep claiming progress long after the step finished.
    renderLiveGroup([
      userMessage("u1"),
      bashAction("a1"),
      bashObservation("o1", "a1"),
    ]);

    expect(screen.queryByTestId("spinner-icon")).not.toBeInTheDocument();
  });

  it("stops spinning when the turn's step failed", () => {
    renderLiveGroup([
      userMessage("u1"),
      bashAction("a1"),
      agentError("e1", "a1"),
    ]);

    expect(screen.queryByTestId("spinner-icon")).not.toBeInTheDocument();
  });

  it("stops spinning when the user rejected the step", () => {
    renderLiveGroup([userMessage("u1"), rejectedAction("a1")]);

    expect(screen.queryByTestId("spinner-icon")).not.toBeInTheDocument();
  });
});
