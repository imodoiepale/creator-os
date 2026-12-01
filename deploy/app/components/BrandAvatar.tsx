'use client';
import { BRANDS, type BrandFilter } from '@/lib/brands';
import { useMyBrands } from './me';

/** Brand avatar: yellow D for Dan, a black-on-white DepthMe mark, both stacked for "All". */
export function BrandAvatar({ brand, size = 32, ring = false }: { brand: BrandFilter; size?: number; ring?: boolean }) {
  const mine = useMyBrands();
  if (brand === 'all') {
    return (
      <span className="bav-stack" style={{ width: size * 1.35, height: size }}>
        {mine.slice(0, 2).reverse().map((b) => <BrandAvatar key={b} brand={b} size={size * 0.78} />)}
      </span>
    );
  }
  return (
    <span className={`bav ${brand} ${ring ? 'ring' : ''}`} style={{ width: size, height: size, fontSize: size * (BRANDS[brand].initial.length > 1 ? 0.36 : 0.46) }}>
      {BRANDS[brand].initial}
    </span>
  );
}
