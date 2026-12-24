// part types the station can inspect
export const PART_TYPES = [
  {
    id: "m-series",
    name: "M-Series Connector",
    detail: "Housing, pins, sockets and epoxy seal",
    epoxy: true,
  },
  {
    id: "cable-assembly",
    name: "Cable Assembly",
    detail: "Backshell, cable entry and epoxy seal",
    epoxy: true,
  },
  {
    id: "pin",
    name: "Pin Contact",
    detail: "Pin straightness, plating and tip condition",
    epoxy: false,
  },
  {
    id: "socket",
    name: "Socket Contact",
    detail: "Socket opening, spring contact and seating",
    epoxy: false,
  },
  {
    id: "housing",
    name: "Connector Housing",
    detail: "Cracks, flash, latch and cavity condition",
    epoxy: false,
  },
];

// ready part profiles, pins fill by itself
export const PART_PROFILES = [
  { id: "custom", name: "Custom / no profile", pins: "", hardware: false },
  { id: "microd-9", name: "Micro-D plug / receptacle - 9 contacts", pins: 9, hardware: true },
  { id: "microd-15", name: "Micro-D plug / receptacle - 15 contacts", pins: 15, hardware: true },
  { id: "microd-21", name: "Micro-D plug / receptacle - 21 contacts", pins: 21, hardware: true },
  { id: "microd-25", name: "Micro-D plug / receptacle - 25 contacts", pins: 25, hardware: true },
  { id: "microd-31", name: "Micro-D plug / receptacle - 31 contacts", pins: 31, hardware: true },
  { id: "microd-37", name: "Micro-D plug / receptacle - 37 contacts", pins: 37, hardware: true },
  { id: "microd-51", name: "Micro-D plug / receptacle - 51 contacts", pins: 51, hardware: true },
  { id: "m12-4", name: "M12 circular - 4 contacts", pins: 4, hardware: false },
  { id: "m12-5", name: "M12 circular - 5 contacts", pins: 5, hardware: false },
  { id: "m12-8", name: "M12 circular - 8 contacts", pins: 8, hardware: false },
];

export const DEMO_SAMPLES = [
  { id: "good", name: "Good part" },
  { id: "low-epoxy", name: "Low epoxy" },
  { id: "high-epoxy", name: "High epoxy" },
  { id: "fod", name: "FOD present" },
  { id: "dirty-shell", name: "Dirty shell" },
  { id: "multiple", name: "Multiple parts" },
];

export const sampleHistory = () => {
  const now = Date.now();
  const rows = [
    ["M-Series Connector", "pass", "Normal", "Clear", 94],
    ["M-Series Connector", "pass", "Normal", "Clear", 91],
    ["Pin Contact", "pass", "N/A", "Clear", 96],
    ["M-Series Connector", "review", "High", "Clear", 83],
    ["Socket Contact", "pass", "N/A", "Clear", 92],
    ["M-Series Connector", "fail", "Low", "Clear", 88],
    ["Cable Assembly", "pass", "Normal", "Clear", 90],
    ["M-Series Connector", "pass", "Normal", "Clear", 95],
  ];
  return rows.map((r, i) => ({
    id: `sample-${i}`,
    time: new Date(now - (rows.length - i) * 17 * 60000).toISOString(),
    part: r[0],
    result: r[1],
    epoxy: r[2],
    fod: r[3],
    confidence: r[4],
    lot: "LOT-1042",
    workOrder: "WO-5821",
    operator: "zenas",
    disposition: r[1] === "pass" ? "Accepted" : r[1] === "review" ? "Rework" : "Rejected",
    note: "",
    sample: true,
    thumb: "",
  }));
};
