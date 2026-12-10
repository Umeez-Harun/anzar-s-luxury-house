import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, MoveRight } from "lucide-react";
import { StoreFooter, StoreHeader } from "@/components/StoreHeader";
import { useStore } from "@/components/StoreProvider";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Anzar's — Objects of Quiet Distinction" },
      {
        name: "description",
        content:
          "Discover considered fine jewellery, leather handbags, ready-to-wear and footwear from Anzar's.",
      },
      { property: "og:title", content: "Anzar's — Objects of Quiet Distinction" },
      {
        property: "og:description",
        content:
          "Explore the Anzar's collections: fine jewellery, handbags, ready-to-wear and footwear.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const { data } = useStore();
  return (
    <div className="store-shell">
      <StoreHeader />
      <main className="home-main">
        <section className="home-intro">
          <div className="home-intro__copy">
            <p className="eyebrow">THE ANZAR'S COLLECTION</p>
            <h1>
              Chosen with
              <br />
              <em>intention.</em>
            </h1>
            <p className="home-intro__description">
              Considered forms, enduring materials, and the quiet pleasure of something made
              beautifully.
            </p>
          </div>
          <div className="home-intro__aside">
            <span>EST. MMXXIV</span>
            <span>CRAFTED TO BE KEPT</span>
          </div>
        </section>
        <section className="category-section">
          <div className="section-heading">
            <div>
              <p className="eyebrow">A WORLD OF ANZAR'S</p>
              <h2>Where would you like to begin?</h2>
            </div>
            <span className="section-heading__note">
              SELECT A COLLECTION <MoveRight />
            </span>
          </div>
          {data.categories.length ? (
            <div className="category-grid">
              {data.categories.map((category, index) => {
                const count = data.products.filter(
                  (product) => product.categoryId === category.id && !product.archived,
                ).length;
                return (
                  <Link
                    key={category.id}
                    to="/collection/$category"
                    params={{ category: category.id }}
                    className={`category-tile category-tile--${index % 4}`}
                  >
                    <div className="category-tile__image-wrap">
                      <img
                        src={category.image}
                        alt={category.name}
                        width={1024}
                        height={1024}
                        loading="lazy"
                      />
                      <span className="category-tile__arrow">
                        <ArrowUpRight />
                      </span>
                    </div>
                    <div className="category-tile__meta">
                      <div>
                        <h3>{category.name}</h3>
                        <span>{String(count).padStart(2, "0")} PIECES</span>
                      </div>
                      <span className="category-tile__index">0{index + 1}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="py-10 text-muted-foreground">Our collections are being prepared.</p>
          )}
        </section>
        <section className="home-note">
          <span className="home-note__line" />
          <p>
            Beautifully made. Thoughtfully chosen.
            <br />
            <em>Always intended to last.</em>
          </p>
          <Link
            to="/collection/$category"
            params={{ category: data.categories[0]?.id ?? "jewellery" }}
          >
            Discover the collection <MoveRight />
          </Link>
        </section>
      </main>
      <StoreFooter />
    </div>
  );
}
