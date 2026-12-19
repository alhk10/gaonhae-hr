import { expect, test } from "bun:test";
import { date, indexAfterRemoval, money } from "./format";

test("money shows the branch currency with cents", () => {
  expect(money(501.4, "SGD")).toBe("S$501.40");
  expect(money(1234.5, "AUD")).toBe("A$1,234.50");
  expect(money(-18, "SGD")).toBe("-S$18.00");
  expect(money(0)).toBe("S$0.00");
});
test("dates are DD/MM/YYYY", () => {
  expect(date("2026-12-19")).toBe("19/12/2026");
  expect(date(null)).toBe("");
});
test("after a decision the deck stays in place or steps back from the end", () => {
  expect(indexAfterRemoval(2, 5)).toBe(2);
  expect(indexAfterRemoval(4, 4)).toBe(3);
  expect(indexAfterRemoval(0, 0)).toBe(0);
});
import { signInProblem } from "./format";

test("a failed sign-in is explained in plain words", () => {
  expect(signInProblem({ status: 400, code: "invalid_credentials", message: "Invalid login credentials" })).toBe("That email or password is not right.");
  expect(signInProblem({ status: 429, message: "Request rate limit reached" })).toBe("Too many attempts. Wait a minute and try again.");
  expect(signInProblem(new Error("Network request failed"))).toBe("Sign-in did not go through. Check the connection and try again.");
});
