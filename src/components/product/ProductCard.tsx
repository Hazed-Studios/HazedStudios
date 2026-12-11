import React, { useState } from 'react';
import type { Product } from '../../types';
import { useCartStore, useNotificationStore } from '../../context/store';
import { useNavigate } from 'react-router-dom';
import { trackMeta } from '../../lib/pixel';
import { isBundleItem } from '../../utils/cartUtils';

interface ProductCardProps {
  product: Product;
  onClick: (product: Product) => void;
}

const ProductCard: React.FC<ProductCardProps> = ({ product, onClick }) => {
  const { addToCart } = useCartStore();
  const { showNotif } = useNotificationStore();
  const SIZES = ['S', 'M', 'L'];
  const stockFor = (size: string) => product.sizeStock[size] || 0;
  // Default to M when it's in stock, otherwise the first size that is -
  // so "Add to Cart" never adds a sold-out size by default.
  const firstAvailable = stockFor('M') > 0 ? 'M' : SIZES.find((s) => stockFor(s) > 0) || 'M';
  const [selectedSize, setSelectedSize] = useState<string>(firstAvailable);
  const [quantity, setQuantity] = useState<number>(1);
  const maxQty = stockFor(selectedSize);
  const sizeAvailable = maxQty > 0;
  const [isHovered, setIsHovered] = useState(false);
  const navigate = useNavigate();

  const trackAdd = () =>
    trackMeta('AddToCart', {
      content_ids: [String(product.dbId)],
      content_name: product.name,
      content_type: 'product',
      num_items: quantity,
      value: product.price * quantity,
      currency: 'EGP',
    });

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!sizeAvailable) return;
    trackAdd();
    addToCart({
      id: product.dbId,
      name: product.name,
      price: product.price,
      oldPrice: product.oldPrice,
      size: selectedSize,
      color: product.name.split('—').pop()?.trim() || product.name,
      visual: product.visual,
      quantity,
    });
    showNotif(`${product.name} added to cart`);
  };

  const handleBuyNow = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!sizeAvailable) return;
    trackAdd();
    addToCart({
      id: product.dbId,
      name: product.name,
      price: product.price,
      oldPrice: product.oldPrice,
      size: selectedSize,
      color: product.name.split('—').pop()?.trim() || product.name,
      visual: product.visual,
      quantity,
    });
    navigate('/checkout');
  };


  const handleSizeSelect = (e: React.MouseEvent, size: string, isAvailable: boolean) => {
    e.stopPropagation();
    if (isAvailable) {
      setSelectedSize(size);
      setQuantity((q) => Math.min(q, stockFor(size)) || 1);
    }
  };

  return (
    <div
      className="prod-card"
      data-cat={product.cat}
      onClick={() => onClick(product)}
      onMouseEnter={() => window.innerWidth > 768 && setIsHovered(true)}
      onMouseLeave={() => window.innerWidth > 768 && setIsHovered(false)}
      style={{ background: 'transparent', border: 'none' }}
    >

      <div className="prod-vis" style={{ borderRadius: '8px', overflow: 'hidden', position: 'relative', background: 'transparent' }}>
        {product.oldPrice && (
          <div style={{
            position: 'absolute',
            top: '12px',
            left: '12px',
            zIndex: 10,
            background: 'rgba(250, 246, 240, 0.95)',
            backdropFilter: 'blur(8px)',
            color: 'var(--dk)',
            fontSize: '10px',
            fontWeight: 700,
            padding: '6px 12px',
            borderRadius: '20px',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            boxShadow: '0 4px 15px rgba(0,0,0,0.05)',
            border: '1px solid rgba(0,0,0,0.05)'
          }}>
            Sale -{Math.round(((product.oldPrice - product.price) / product.oldPrice) * 100)}%
          </div>
        )}
        {product.visual && (product.visual.includes('images/') || product.visual.startsWith('http')) ? (
          <>
            <img src={product.visual} alt={product.name} loading="lazy" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'contain', display: 'block', borderRadius: '8px', opacity: isHovered && product.gallery?.length ? 0 : 1, transition: 'opacity 0.4s ease', mixBlendMode: 'multiply' }} />
            {product.gallery && product.gallery.length > 0 && (
              <img src={product.gallery[0]} alt={product.name} loading="lazy" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block', borderRadius: '8px', opacity: isHovered ? 1 : 0, transition: 'opacity 0.4s ease', mixBlendMode: 'multiply' }} />
            )}
          </>
        ) : (
          <div className="prod-sym">{product.visual || 'H.S'}</div>
        )}

        <div className="prod-hover" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="size-row" style={{ margin: 0, padding: 0 }}>
              {SIZES.map((s) => {
                const isOk = (product.sizeStock[s] || 0) > 0;
                return (
                  <button
                    key={s}
                    className={`sz ${selectedSize === s ? 'on' : ''} ${!isOk ? 'out-of-stock' : ''}`}
                    style={{ opacity: isOk ? 1 : 0.4, cursor: isOk ? 'pointer' : 'not-allowed', width: '28px', height: '28px', minWidth: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
                    onClick={(e) => handleSizeSelect(e, s, isOk)}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '10px', textTransform: 'uppercase', color: 'var(--bg)', letterSpacing: '.1em', opacity: 0.8, marginRight: '4px' }}>QTY</span>
              <button style={{ background: 'none', border: '1px solid rgba(255,255,255,0.4)', color: '#fff', padding: '0px 6px', borderRadius: '4px', height: '24px' }} onClick={(e) => { e.stopPropagation(); setQuantity(Math.max(1, quantity - 1)); }} aria-label="Decrease quantity">-</button>
              <span style={{ fontSize: '11px', color: '#fff', minWidth: '12px', textAlign: 'center' }}>{quantity}</span>
              <button style={{ background: 'none', border: '1px solid rgba(255,255,255,0.4)', color: '#fff', padding: '0px 6px', borderRadius: '4px', height: '24px' }} onClick={(e) => { e.stopPropagation(); setQuantity(Math.min(quantity + 1, Math.max(maxQty, 1))); }} disabled={quantity >= maxQty} aria-label="Increase quantity">+</button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              className="btn-atc"
              style={{ flex: 1, padding: '8px 0', fontSize: '11px' }}
              onClick={handleAddToCart}
              disabled={product.stock === 0 || !sizeAvailable}
            >
              {product.stock === 0 ? 'Sold Out' : 'Add to Cart'}
            </button>
            {product.stock > 0 && (
              <button
                className="btn-atc"
                style={{ flex: 1, padding: '8px 0', fontSize: '11px', background: 'transparent', color: '#fff', border: '1px solid #fff' }}
                onClick={handleBuyNow}
              >
                Buy Now
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="prod-info">
        <div>
          <div className="prod-name">
            {product.name.toUpperCase()}
          </div>
          <div className="prod-cat">{product.cat}</div>
        </div>
        <div className="prod-price" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'nowrap' }}>
            {product.oldPrice && (
              <span style={{ textDecoration: 'line-through', color: 'var(--mu)', opacity: 0.6, whiteSpace: 'nowrap', fontSize: '13px' }}>
                {product.oldPrice.toLocaleString()} EGP
              </span>
            )}
            <span style={{ whiteSpace: 'nowrap', color: 'var(--cr)', fontWeight: 600, fontSize: '15px' }}>{product.price.toLocaleString()} EGP</span>
          </div>
          {isBundleItem(product) && (
            <div style={{ fontSize: '10.5px', color: 'var(--cr)', letterSpacing: '0.04em', background: 'rgba(192, 127, 69, 0.08)', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
              Bundle: 2 for 1,200 | 3 for 1,650
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductCard;
