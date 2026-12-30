export type DebtNotificationSeverity = "critical" | "warning";

export function debtNotificationSeverity(dueDate: Date, now: Date) : DebtNotificationSeverity {
  return dueDate.getTime() < now.getTime() ? "critical" : "warning";
}
