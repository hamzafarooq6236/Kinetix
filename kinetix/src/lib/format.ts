export const rupees = (n: number) => `Rs ${n.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
export const when = (date: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone }).format(date) + ` (${timeZone === "Asia/Karachi" ? "PKT" : timeZone})`;
export const day = (value: string | Date) => {
  const d = new Date(value);
  return Number.isNaN(+d) ? "Not set" : new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(d);
};
export const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
/** "PendingRetry" becomes "Pending retry". */
export const words = (value: string) => value.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/ ([A-Z])/g, (m) => m.toLowerCase());
