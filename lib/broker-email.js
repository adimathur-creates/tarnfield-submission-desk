// The email that asks a broker for missing items. An assistant reads it, edits it if needed, and sends it.
// This was an AI agent at first. In testing it added filler, once left out the client's name, and once returned
// broken data. The wording hardly changes from file to file, so a template is safer, faster and free.
export function brokerEmail({ insured, items }) {
  const one = items.length === 1;
  return {
    subject: `${insured}: ${one ? "one item" : `${items.length} items`} needed`,
    body: [
      "Hello,", "", `Thank you for sending us ${insured}. Before an underwriter can look at it, we need:`, "",
      ...items.map((item, i) => `${i + 1}. ${item}`), "",
      `Please reply to this email with ${one ? "it" : "everything together"} and we will pick the file straight back up.`, "", "Regards,", "Tarnfield underwriting team",
    ].join("\n"),
  };
}
