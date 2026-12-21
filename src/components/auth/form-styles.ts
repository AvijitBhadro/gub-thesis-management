export const authInputClass = "field";

const actions = {
  primary: "action action-primary",
  secondary: "action action-secondary",
  decision: "action action-decision",
  danger: "action action-danger",
};

export type ActionTone = keyof typeof actions;

export function actionClass(tone: ActionTone = "primary") {
  return actions[tone];
}

export const authSubmitClass = `${actionClass()} w-full`;
