import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useProducts } from '../hooks/useProducts';
import ProductCard from '../components/product/ProductCard';
import { bundlesActive } from '../utils/cartUtils';

interface HomeProps {
  onOpenCart: () => void;
}

const PageLoader = () => (
  <div style={{ position: 'fixed', inset: 0, zIndex: 99999, display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#faf6f0' }}>
    <img
      src={`${import.meta.env.BASE_URL}images/logo.png`}
      alt="Loading..."
      style={{ height: '140px', objectFit: 'contain', animation: 'pulse 1.5s ease-in-out infinite' }}
    />
    <style>{`@keyframes pulse { 0%, 100% { opacity: 0.5; transform: scale(0.95); } 50% { opacity: 1; transform: scale(1); } }`}</style>
  </div>
);

// Web-optimised copy of IMG_9107.webp (1600x2400, ~160 KB instead of 4000x6000, ~1.5 MB)
const heroImageUrl = `${import.meta.env.BASE_URL}images/opt/hero.webp`;

const Home: React.FC<HomeProps> = () => {
  const navigate = useNavigate();
  const { products } = useProducts();
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    const img = new Image();
    img.onload = () => setImgLoaded(true);
    // Never leave the visitor stuck on the loader if the photo fails or is slow.
    img.onerror = () => setImgLoaded(true);
    const fallback = setTimeout(() => setImgLoaded(true), 4000);
    img.src = heroImageUrl;
    return () => clearTimeout(fallback);
  }, []);

  return (
    <div className="home-wrapper">
      {!imgLoaded && <PageLoader />}
      <section className="hero" style={{ backgroundImage: `url('${heroImageUrl}')`, opacity: imgLoaded ? 1 : 0, transition: 'opacity 0.8s ease' }}>
        {/* Soft dark gradients top (behind the light nav) and bottom (behind the copy) */}
        <div className="hx-scrim" aria-hidden="true" />
        <div className="hx-copy">
          <span className="hx-kicker">Collection 01 · Premium Linen</span>
          <h1 className="hx-title">Timeless Linen</h1>
          <p className="hx-sub">Breathable linen shirts, designed in Cairo.</p>
          <div className="hx-actions">
            <button className="hx-btn" onClick={() => navigate('/shop')}>
              <span>Shop the Collection</span>
              <ArrowRight size={16} strokeWidth={1.5} className="hx-btn-arrow" />
            </button>
            <Link to="/lookbook" className="hx-link">View Lookbook</Link>
          </div>
        </div>
      </section>

      <div className="mq" aria-hidden="true">
        <div className="mq-track">
          {[...Array(12)].map((_, idx) => (
            <div className="mq-item" key={idx}>
              Through The Haze, Elegance Remains <span style={{ color: 'var(--cr)', margin: '0 8px', fontStyle: 'normal' }}>|</span>
            </div>
          ))}
        </div>
      </div>

      {/* Featured products */}
      <section className="hs-section">
        <div className="hs-head">
          <span className="hs-kicker">The Collection</span>
          <h2 className="hs-title">Polo Linen Shirts</h2>
          <Link to="/shop" className="hs-more">View all <ArrowRight size={14} strokeWidth={1.5} /></Link>
        </div>
        <div className="hs-grid">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} onClick={(p) => navigate(`/product/${p.id}`)} />
          ))}
        </div>
      </section>

      {/* Brand story */}
      <section className="hs-story">
        <div className="hs-story-img">
          <img src={`${import.meta.env.BASE_URL}images/opt/4N-v2.webp`} alt="Natural Linen shirt styled with a bag" loading="lazy" />
        </div>
        <div className="hs-story-copy">
          <span className="hs-kicker">Hazed Studios</span>
          <h2 className="hs-title">Through the haze,<br />elegance remains.</h2>
          <p>
            Premium linen that breathes through warm Cairo days, softens with every wear, and pairs as easily with
            tailored trousers as with denim.
          </p>
          <Link to="/lookbook" className="hs-cta">Explore the Lookbook <ArrowRight size={14} strokeWidth={1.5} /></Link>
        </div>
      </section>

      {/* Bundle offer (only while the shirts are at the bundle price) */}
      {bundlesActive(products) && (
      <section className="hs-offer">
        <span className="hs-kicker">Bundle &amp; Save</span>
        <div className="hs-offer-tiers">
          <div><strong>2 shirts</strong><span>1,200 EGP</span></div>
          <div className="hs-offer-sep" aria-hidden="true" />
          <div><strong>3 shirts</strong><span>1,650 EGP</span></div>
        </div>
        <button className="hx-btn hx-btn--dark" onClick={() => navigate('/shop')}>
          <span>Build Your Bundle</span>
          <ArrowRight size={16} strokeWidth={1.5} className="hx-btn-arrow" />
        </button>
      </section>
      )}
    </div>
  );
};

export default Home;
