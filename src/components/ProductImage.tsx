import type { Product } from "@/lib/shop";
import { cn } from "@/lib/utils";
import { PackageOpen } from "lucide-react";

export function ProductImage({ product, className, eager = false }: { product: Product; className?: string; eager?: boolean }) {
  return (
    <div className={cn("product-photo flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl", className)}>
      {product.image ? (
        <img
          src={product.image}
          alt={`${product.name}${product.representativeImage ? " — similar product photo; packaging may differ" : " — product packaging"}`}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          width={400}
          height={400}
          className="h-full w-full object-contain p-3"
        />
      ) : (
        <div
          role="img"
          aria-label={`${product.name} photo unavailable`}
          className="flex h-full w-full flex-col items-center justify-center gap-2 bg-muted p-3 text-center text-muted-foreground"
        >
          <PackageOpen aria-hidden="true" className="h-8 w-8" />
          <span className="text-xs font-medium">Photo unavailable</span>
        </div>
      )}
    </div>
  );
}