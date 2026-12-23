// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RatingStars, ratingFillVars } from "./rating-stars";

describe("RatingStars (single-element rendering, A07 perf)", () => {
  it("splits the rating into whole stars and the fraction of the next star", () => {
    expect(ratingFillVars(3.6)).toEqual({ "--rating-full": 3, "--rating-part": 0.6 });
    expect(ratingFillVars(5)).toEqual({ "--rating-full": 5, "--rating-part": 0 });
    expect(ratingFillVars(0)).toEqual({ "--rating-full": 0, "--rating-part": 0 });
  });

  it("clamps out-of-range and non-numeric ratings", () => {
    expect(ratingFillVars(7)).toEqual({ "--rating-full": 5, "--rating-part": 0 });
    expect(ratingFillVars(-1)).toEqual({ "--rating-full": 0, "--rating-part": 0 });
    expect(ratingFillVars(Number.NaN)).toEqual({ "--rating-full": 0, "--rating-part": 0 });
  });

  it("renders one element for the stars (no per-star SVGs) with an accessible label", () => {
    const { container } = render(<RatingStars rating={4.5} reviewsCount={12} />);
    const stars = screen.getByRole("img");
    expect(stars).toHaveClass("rating-stars");
    expect(stars).toHaveAttribute("aria-label", expect.stringContaining("৪.৫"));
    expect(stars.childElementCount).toBe(0);
    expect(container.querySelectorAll("svg")).toHaveLength(0);
    expect(stars.style.getPropertyValue("--rating-full")).toBe("4");
    expect(stars.style.getPropertyValue("--rating-part")).toBe("0.5");
  });

  it("uses the larger star size for size=md", () => {
    render(<RatingStars rating={3} size="md" />);
    expect(screen.getByRole("img")).toHaveClass("rating-stars", "rating-stars-md");
  });
});
