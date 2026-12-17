import { render, screen, within } from "@testing-library/react";
import { describe, it, expect } from "bun:test";
import { clickWithAct } from "@test-utils/clickWithAct";
import { DEFAULT_LOCALE } from "@config/i18n";
import PopularSectionClient from "./PopularSectionClient";
import type { ProductCacheMetadata, ProductSummary } from "@/types/products";
import { getTestTranslations } from "@test-utils/translations";

const sampleProducts: ProductSummary[] = [
  {
    id: 1,
    slug: "sample-one",
    name: "Coello One Classic Tee",
    price: 48,
    priceMinor: 4800,
    currencyCode: "GBP",
    gender: "Women",
    category: "popular",
    imageUrl: "/athletes/vertical/main-secondary-6.jpg",
    link: {
      type: "variant",
      gender: "female",
      color: "Stone Gray",
    },
  },
  {
    id: 2,
    slug: "sample-two",
    name: "Coello One Training Tee",
    price: 52,
    priceMinor: 5200,
    currencyCode: "GBP",
    gender: "Men",
    category: "popular",
    imageUrl: "/athletes/vertical/main-secondary-7.jpg",
    link: {
      type: "variant",
      gender: "male",
      color: "Sea Blue",
    },
  },
  {
    id: 3,
    slug: "sample-accessory",
    name: "Coello Resistance Bands",
    price: 20,
    priceMinor: 2000,
    currencyCode: "GBP",
    gender: "Unisex",
    category: "accessories",
    imageUrl: "/accessories/resistance-bands.png",
    link: {
      type: "accessory",
    },
  },
];

const hydratedCache: ProductCacheMetadata = {
  source: "database",
  updatedAt: Date.now(),
  stale: false,
  hit: false,
};

const HOME_COPY = getTestTranslations("home");
const POPULAR_COPY = HOME_COPY.popularSection;

const getFilterLabel = (key: string) => {
  const filter = POPULAR_COPY.filters.find((item) => item.key === key);
  return filter?.ariaLabel ?? filter?.label ?? key;
};

const PRODUCT_CARD_NAME_PATTERN = new RegExp(
  POPULAR_COPY.aria.productCard.replace("{productName}", ".*"),
  "i",
);

describe("PopularSection", () => {
  it("filters by fit and builds the matching variant link", async () => {
    render(<PopularSectionClient products={sampleProducts} cache={hydratedCache} />);
    const list = screen.getByRole("list", { name: POPULAR_COPY.aria.list });

    const womenFilter = screen.getByRole("button", { name: getFilterLabel("women") });
    await clickWithAct(womenFilter);
    expect(womenFilter.getAttribute("aria-pressed")).toBe("true");
    expect(within(list).getAllByRole("article", { name: PRODUCT_CARD_NAME_PATTERN })).toHaveLength(
      1,
    );
    expect(
      within(list).getByRole("article", {
        name: POPULAR_COPY.aria.productCard.replace("{productName}", "Coello One Classic Tee"),
      }),
    ).toBeTruthy();

    await clickWithAct(screen.getByRole("button", { name: getFilterLabel("men") }));
    const menCard = within(list).getByRole("article", {
      name: POPULAR_COPY.aria.productCard.replace("{productName}", "Coello One Training Tee"),
    });
    expect(within(list).getAllByRole("article", { name: PRODUCT_CARD_NAME_PATTERN })).toHaveLength(
      1,
    );

    const browseLink = within(menCard).getByRole("link", { name: POPULAR_COPY.actions.browse });
    expect(browseLink.getAttribute("href")).toBe(
      `/${DEFAULT_LOCALE}/sample-two?gender=male&color=Sea+Blue&size=M`,
    );
  });
});
