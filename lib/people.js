// Stand-in for Tarnfield's sign-in. In real use the person comes from their work login, not from a menu.
export const PEOPLE = [
  { id: "joan", name: "Joan Pruitt", role: "Assistant" },
  { id: "marcus", name: "Marcus Bell", role: "Underwriter" },
  { id: "helen", name: "Helen Ostrow", role: "Senior underwriter" },
  { id: "graham", name: "Graham Tully", role: "Chief Underwriting Officer" },
  { id: "nadia", name: "Nadia Rahman", role: "Compliance" },
];
export const personById = (id) => PEOPLE.find((p) => p.id === id);
