import { PRODUCT_SOURCE_STYLES } from "./catalogue";

interface ProductSourceBadgesProps {
  product: { is_purchasable: number; is_manufacturable: number };
}

// Whether a product is bought, made, or both
export default function ProductSourceBadges({ product }: ProductSourceBadgesProps) {
  return (
    <div className="flex flex-wrap gap-1">
      {product.is_purchasable ? (
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${PRODUCT_SOURCE_STYLES.purchasable}`}>
          Purchased
        </span>
      ) : null}
      {product.is_manufacturable ? (
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${PRODUCT_SOURCE_STYLES.manufacturable}`}>
          Manufactured
        </span>
      ) : null}
    </div>
  );
}
