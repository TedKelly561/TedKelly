// Made-up tickets for the Ticket Map demo.
// Every name, city spread, vendor, tech and number here is invented.
// Nothing in this folder talks to any server except the font and map
// libraries the page loads from public CDNs.
(function () {
  // Small seeded random number generator, so the demo looks the same on every load.
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // Metro centers [city, state, lat, lon, weight].
  const CITIES = [
    ["New York", "NY", 40.71, -74.01, 9], ["Los Angeles", "CA", 34.05, -118.24, 9], ["Chicago", "IL", 41.88, -87.63, 6],
    ["Houston", "TX", 29.76, -95.37, 6], ["Phoenix", "AZ", 33.45, -112.07, 5], ["Philadelphia", "PA", 39.95, -75.17, 4],
    ["San Antonio", "TX", 29.42, -98.49, 3], ["San Diego", "CA", 32.72, -117.16, 4], ["Dallas", "TX", 32.78, -96.80, 6],
    ["Austin", "TX", 30.27, -97.74, 3], ["Jacksonville", "FL", 30.33, -81.66, 3], ["Columbus", "OH", 39.96, -83.00, 3],
    ["Charlotte", "NC", 35.23, -80.84, 3], ["Indianapolis", "IN", 39.77, -86.16, 2], ["Seattle", "WA", 47.61, -122.33, 4],
    ["Denver", "CO", 39.74, -104.99, 4], ["Nashville", "TN", 36.16, -86.78, 3], ["Boston", "MA", 42.36, -71.06, 4],
    ["Portland", "OR", 45.52, -122.68, 3], ["Las Vegas", "NV", 36.17, -115.14, 3], ["Detroit", "MI", 42.33, -83.05, 4],
    ["Atlanta", "GA", 33.75, -84.39, 5], ["Miami", "FL", 25.76, -80.19, 5], ["Orlando", "FL", 28.54, -81.38, 4],
    ["Tampa", "FL", 27.95, -82.46, 4], ["Minneapolis", "MN", 44.98, -93.27, 3], ["St. Louis", "MO", 38.63, -90.20, 2],
    ["Kansas City", "MO", 39.10, -94.58, 2], ["Salt Lake City", "UT", 40.76, -111.89, 2], ["Sacramento", "CA", 38.58, -121.49, 3],
    ["San Jose", "CA", 37.34, -121.89, 3], ["Raleigh", "NC", 35.78, -78.64, 2], ["Pittsburgh", "PA", 40.44, -79.99, 2],
    ["Cincinnati", "OH", 39.10, -84.51, 2], ["Cleveland", "OH", 41.50, -81.69, 2], ["Milwaukee", "WI", 43.04, -87.91, 1],
    ["Albuquerque", "NM", 35.08, -106.65, 1], ["Tucson", "AZ", 32.22, -110.97, 2], ["Oklahoma City", "OK", 35.47, -97.52, 1],
    ["Louisville", "KY", 38.25, -85.76, 1], ["Baltimore", "MD", 39.29, -76.61, 2], ["Richmond", "VA", 37.54, -77.44, 2],
    ["Boise", "ID", 43.62, -116.20, 1], ["Omaha", "NE", 41.26, -95.93, 1], ["New Orleans", "LA", 29.95, -90.07, 1],
    ["Birmingham", "AL", 33.52, -86.80, 1], ["Hartford", "CT", 41.76, -72.69, 1], ["Honolulu", "HI", 21.31, -157.86, 1],
    ["Anchorage", "AK", 61.22, -149.90, 1], ["Spokane", "WA", 47.66, -117.43, 1],
  ];
  const VENDORS = [["Vendor A", 34], ["Vendor B", 28], ["Vendor C", 16], ["Vendor D", 12], ["Vendor E", 10]];
  // Invented technicians, each with a home metro they mostly cover.
  const TECHS = [
    ["Rowan P.", ["New York", "Philadelphia", "Hartford", "Boston", "Baltimore"]],
    ["Mara K.", ["Los Angeles", "San Diego", "Las Vegas"]],
    ["Devin S.", ["Chicago", "Milwaukee", "Indianapolis", "Detroit"]],
    ["Ines B.", ["Houston", "San Antonio", "Austin", "New Orleans"]],
    ["Theo V.", ["Dallas", "Oklahoma City", "Austin"]],
    ["Priya N.", ["Phoenix", "Tucson", "Albuquerque"]],
    ["Sam D.", ["Miami", "Orlando", "Tampa", "Jacksonville"]],
    ["Lena F.", ["Atlanta", "Birmingham", "Nashville", "Charlotte"]],
    ["Omar G.", ["Seattle", "Portland", "Spokane", "Anchorage"]],
    ["Kai W.", ["Denver", "Salt Lake City", "Boise", "Omaha", "Kansas City"]],
    ["Nora J.", ["Columbus", "Cincinnati", "Cleveland", "Pittsburgh", "Louisville"]],
    ["Felix T.", ["San Jose", "Sacramento", "Honolulu"]],
    ["June A.", ["Raleigh", "Richmond", "Charlotte", "Baltimore"]],
    ["Hugo L.", ["Minneapolis", "St. Louis", "Kansas City", "Milwaukee"]],
  ];
  const COUNT = 168;

  function pick(r, list) { let total = 0; list.forEach(x => total += x[x.length - 1]); let n = r() * total; for (const x of list) { n -= x[x.length - 1]; if (n <= 0) return x; } return list[list.length - 1]; }

  function tickets(now) {
    const r = rng(20261120);
    const day = 86400000, today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const out = [];
    for (let i = 0; i < COUNT; i++) {
      const c = pick(r, CITIES);
      const vendor = pick(r, VENDORS)[0];
      const homeTechs = TECHS.filter(t => t[1].includes(c[0]));
      const tech = homeTechs.length ? homeTechs[Math.floor(r() * homeTechs.length)] : TECHS[Math.floor(r() * TECHS.length)];
      const unassigned = r() < 0.09;
      const openedDays = 2 + Math.floor(r() * r() * 45);
      const opened = new Date(today - openedDays * day);
      const roll = r();
      let parts, days = null;
      if (roll < 0.32) {
        const st = ["In transit", "Label created", "No tracking yet", "Out for delivery"][Math.floor(r() * 4)];
        parts = { kind: "waiting", since: null, label: "Waiting on parts - " + st };
      } else if (roll < 0.86) {
        days = Math.min(openedDays - 1, Math.floor(r() * r() * 26));
        if (days < 0) days = 0;
        parts = { kind: "arrived", since: new Date(today - days * day), exact: true, label: "Parts arrived" };
      } else {
        days = openedDays;
        parts = { kind: "noparts", since: opened, exact: true, label: "No parts needed - counting from ticket date" };
      }
      const lat = c[2] + (r() - 0.5) * 0.5, lon = c[3] + (r() - 0.5) * 0.6;
      const sched = !unassigned && parts.kind !== "waiting" && r() < 0.45 ? new Date(today + (1 + Math.floor(r() * 9)) * day) : null;
      out.push({
        id: "DEMO-" + (4100 + i), row: i + 2, vendor, caseNum: String(70000 + Math.floor(r() * 29999)), opened,
        customer: "Demo customer " + (i + 1), address: c[0] + ", " + c[1],
        techEmail: unassigned ? "" : tech[0].toLowerCase().replace(/[^a-z]/g, ""), tech: unassigned ? "" : tech[0],
        scheduled: sched ? sched.toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "",
        unassigned, parts, days, ll: [lat, lon], prec: "zip",
      });
    }
    return out;
  }
  // Invented technician home bases: in the suburbs of the first metro each tech covers.
  function techs() {
    const r = rng(1121);
    return TECHS.map(t => {
      const c = CITIES.find(x => x[0] === t[1][0]);
      const ang = r() * Math.PI * 2, dist = 0.55 + r() * 0.35;   // degrees out from the city center (suburbs)
      return { name: t[0], email: t[0].toLowerCase().replace(/[^a-z]/g, ""), base: c[0] + ", " + c[1],
        ll: [c[2] + Math.sin(ang) * dist, c[3] + Math.cos(ang) * dist * 1.3] };
    });
  }
  window.TICKETMAP_DEMO = { tickets, techs };
})();
