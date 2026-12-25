/**
 * Commercial launch configuration — prepared, never auto-activated.
 * Prices/prizes below are launch proposals for Luca to confirm; checkout
 * and prize promises stay OFF until every legal gate is explicitly true
 * in the environment (data display licence + counsel-approved terms).
 * No purchase is made or implied by this file.
 */
export const PLANS = [
  {
    id: "free",
    name: "Free",
    priceLabel: "€0",
    cadence: "forever",
    features: [
      "Dashboard with portfolio chart and watchlist",
      "Global markets globe and session states",
      "Core screeners and rankings",
      "Challenges entry (daily leaderboard)",
    ],
  },
  {
    id: "premium",
    name: "Premium",
    // Proposed launch price, shown as such until checkout opens.
    priceLabel: "€19.99",
    cadence: "per month · proposed launch price, not yet on sale",
    features: [
      "Everything in Free",
      "Full Technical workspace with every drawing tool and indicator",
      "Trade Republic CSV portfolio import",
      "Weekly and monthly challenge seasons",
      "Priority data refresh and alerts",
    ],
  },
] as const;

export const CHALLENGE_PRIZES = [
  { period: "Daily", prize: "Friday badge + leaderboard honour (no cash prize)" },
  { period: "Weekly", prize: "Proposed: 1 month Premium for the winner, once Premium opens" },
  { period: "Monthly", prize: "Proposed: 3 months Premium + champion badge, once Premium opens" },
] as const;

export interface LaunchGates {
  dataDisplayLicence: boolean;
  counselApprovedTerms: boolean;
  prizeRulesApproved: boolean;
}

/** All gates must be explicitly enabled; defaults keep selling closed. */
export function launchGates(env: Record<string, string | undefined> = process.env): LaunchGates {
  return {
    dataDisplayLicence: env.FRIDAY_DATA_DISPLAY_LICENCE === "true",
    counselApprovedTerms: env.FRIDAY_TERMS_COUNSEL_APPROVED === "true",
    prizeRulesApproved: env.FRIDAY_PRIZE_RULES_APPROVED === "true",
  };
}

export function checkoutOpen(gates: LaunchGates = launchGates()): boolean {
  return gates.dataDisplayLicence && gates.counselApprovedTerms;
}

export function prizesPromised(gates: LaunchGates = launchGates()): boolean {
  return checkoutOpen(gates) && gates.prizeRulesApproved;
}

export const INDEPENDENCE_STATEMENT =
  "Friday Terminal is an independent product with its own name, logo, interface, copy, globe and calculations. It is not affiliated with, endorsed by or sponsored by any other market terminal, exchange, broker or data vendor. Company names and logos are shown only to identify the instruments and belong to their owners.";
