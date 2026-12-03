import { describe, expect, it } from "vitest";
import {
  getLiveActivityStatus,
  type LiveActivityStatus,
} from "./use-live-activity-status";
import type { OpenHandsEvent } from "#/types/agent-server/core";

const userMessage = (id: string, text = "Fix the failing test") =>
  ({
    id,
    timestamp: "2026-12-03T10:00:00Z",
    source: "user",
    kind: "MessageEvent",
    llm_message: { role: "user", content: [{ type: "text", text }] },
  }) as unknown as OpenHandsEvent;

const thinkAction = (id: string) =>
  ({
    id,
    timestamp: "2026-12-03T10:00:01Z",
    source: "agent",
    tool_name: "think",
    tool_call_id: `call-${id}`,
    kind: "ActionEvent",
    action: { kind: "ThinkAction", thought: [] },
  }) as unknown as OpenHandsEvent;

const bashAction = (id: string, toolCallId = id) =>
  ({
    id,
    timestamp: "2026-12-03T10:00:02Z",
    source: "agent",
    tool_name: "execute_bash",
    tool_call_id: toolCallId,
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

const status = (history: OpenHandsEvent[], running = true) =>
  getLiveActivityStatus(running, history);

describe("getLiveActivityStatus", () => {
  it("reports thinking while the model has not produced its first step", () => {
    expect(status([userMessage("u1")])).toEqual({
      isThinking: true,
      hasRunningToolCall: false,
    });
  });

  it("reports a running tool call while its observation is pending", () => {
    const expected: LiveActivityStatus = {
      isThinking: true,
      hasRunningToolCall: true,
    };

    expect(
      status([userMessage("u1"), acpToolCall("c1", "in_progress")]),
    ).toEqual(expected);
  });

  it("reports thinking between resolved steps and the next one", () => {
    // The model is deciding the next step: nothing is in flight yet.
    expect(
      status([
        userMessage("u1"),
        bashAction("a1"),
        bashObservation("o1", "a1"),
      ]),
    ).toEqual({ isThinking: true, hasRunningToolCall: false });
  });

  it("ignores think steps when finding the running tool call", () => {
    expect(
      status([
        userMessage("u1"),
        thinkAction("t1"),
        bashAction("a1"),
        bashObservation("o1", "a1"),
      ]),
    ).toEqual({ isThinking: true, hasRunningToolCall: false });
  });

  it("stops thinking when the turn's step failed", () => {
    // A failed step leaves the execution status RUNNING, but the reply is
    // over: claiming "Thinking" would show a spinner on a stuck conversation.
    expect(
      status([userMessage("u1"), bashAction("a1"), agentError("e1", "a1")]),
    ).toEqual({ isThinking: false, hasRunningToolCall: false });
  });

  it("stops thinking when the user interrupted the step", () => {
    expect(status([userMessage("u1"), rejectedAction("a1")])).toEqual({
      isThinking: false,
      hasRunningToolCall: false,
    });
  });

  it("keeps thinking for a new prompt after an earlier failure", () => {
    expect(
      status([
        userMessage("u1"),
        bashAction("a1"),
        agentError("e1", "a1"),
        userMessage("u2", "Try again"),
      ]),
    ).toEqual({ isThinking: true, hasRunningToolCall: false });
  });

  it("does not think before any prompt was sent", () => {
    expect(status([thinkAction("t1")])).toEqual({
      isThinking: false,
      hasRunningToolCall: false,
    });
  });

  it("does not think when the agent is not running", () => {
    expect(status([userMessage("u1"), bashAction("a1")], false)).toEqual({
      isThinking: false,
      hasRunningToolCall: false,
    });
  });
});
