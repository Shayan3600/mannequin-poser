import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ReferenceCard } from "./ReferenceCard";
import type { ReferenceImage } from "./referenceTypes";

const reference: ReferenceImage = {
  id: "reference-1",
  title: "Window portrait",
  alt: "Person seated beside a window",
  thumbnailUrl: "https://example.com/thumb.jpg",
  imageUrl: "https://example.com/full.jpg",
  landingUrl: "https://example.com/source",
  creator: "A. Artist",
  creatorUrl: "https://example.com/artist",
  licenseName: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  attribution: "A. Artist, CC BY 4.0",
  source: "wikimedia",
  matchReason: "Keyword match for Seated",
};

describe("ReferenceCard", () => {
  it("shows provenance and supports pinning", async () => {
    const onTogglePin = vi.fn();
    render(<ReferenceCard reference={reference} pinned={false} onTogglePin={onTogglePin} />);

    expect(screen.getByRole("img", { name: reference.alt })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "A. Artist" })).toHaveAttribute(
      "href",
      reference.creatorUrl,
    );
    expect(screen.getByRole("link", { name: "CC BY 4.0" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View on Wikimedia Commons" })).toHaveAttribute(
      "href",
      reference.landingUrl,
    );

    const image = screen.getByRole("img", { name: reference.alt });
    fireEvent.error(image);
    expect(image).toHaveAttribute("src", reference.imageUrl);

    await userEvent.click(screen.getByRole("button", { name: "Pin" }));
    expect(onTogglePin).toHaveBeenCalledWith(reference);
  });

  it("names the source link for Pexels results", () => {
    render(
      <ReferenceCard
        reference={{ ...reference, id: "pexels-1", source: "pexels" }}
        pinned={false}
        onTogglePin={vi.fn()}
      />,
    );

    expect(screen.getByRole("link", { name: "View on Pexels" })).toHaveAttribute(
      "href",
      reference.landingUrl,
    );
  });

  it("visualizes local pose similarity as an accessible meter", () => {
    render(
      <ReferenceCard
        reference={{ ...reference, matchReason: "73% pose similarity · mirrored view" }}
        pinned={false}
        onTogglePin={vi.fn()}
      />,
    );

    expect(screen.getByRole("progressbar", { name: "73% pose match" })).toHaveAttribute(
      "value",
      "73",
    );
  });
});
