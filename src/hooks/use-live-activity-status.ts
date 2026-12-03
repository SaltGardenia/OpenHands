import type { OpenHandsEvent } from "#/types/agent-server/core";
import {
  isACPToolCallEvent,
  isActionEvent,
  isAgentErrorEvent,
  isAskUserActionEvent,
  isObservationEvent,
  isUserMessageEvent,
} from "#/types/agent-server/type-guards";

/**
 * Whether the agent is owed a reply right now.
 *
 * `running` is the agent's execution status, which stays RUNNING after a
 * failed step and after the user interrupts it. "Thinking" is a term of art,
 * so it may only be claimed while a step is in flight or a prompt is waiting
 * for its first step. `history` is the full conversation history in display
 * order.
 */
export type LiveActivityStatus = {
  /** The agent is working on the last prompt: show the live step or "Thinking". */
  isThinking: boolean;
  /** The agent is taking a step that has not resolved yet. */
  hasRunningToolCall: boolean;
};

/** The history from the latest user prompt onward, without Think steps. */
function currentTurnEvents(history: OpenHandsEvent[]) {
  let lastPromptIndex = -1;
  history.forEach((event, index) => {
    if (isUserMessageEvent(event) || isAskUserActionEvent(event)) {
      lastPromptIndex = index;
    }
  });
  return history
    .slice(lastPromptIndex + 1)
    .filter(
      (event) =>
        !(isActionEvent(event) && event.action.kind === "ThinkAction") &&
        !(
          isObservationEvent(event) &&
          event.observation.kind === "ThinkObservation"
        ),
    );
}

export function getLiveActivityStatus(
  running: boolean,
  history: OpenHandsEvent[],
): LiveActivityStatus {
  if (!running) return { isThinking: false, hasRunningToolCall: false };

  const lastEvent = history[history.length - 1];
  const hasPendingPrompt =
    history.some(isUserMessageEvent) ||
    (!!lastEvent && isAskUserActionEvent(lastEvent));
  if (!hasPendingPrompt)
    return { isThinking: false, hasRunningToolCall: false };

  const turn = currentTurnEvents(history);
  // A failed step or a step the user rejected ends the reply: the agent stays
  // RUNNING until it is continued, but the next activity is the user's.
  const promptFailed =
    turn.some(isAgentErrorEvent) ||
    turn.some(
      (event) =>
        (event as { is_user_rejected?: boolean }).is_user_rejected === true,
    );
  if (promptFailed) return { isThinking: false, hasRunningToolCall: false };

  const hasRunningToolCall = turn.some(
    (event) =>
      isACPToolCallEvent(event) &&
      (event.status === "pending" || event.status === "in_progress"),
  );
  return { isThinking: true, hasRunningToolCall };
}
