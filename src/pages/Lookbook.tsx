import React from 'react';
import { Link } from 'react-router-dom';

const base = import.meta.env.BASE_URL;

// Real campaign shots instead of the old "LOOK 01…06" grey placeholders.
// To change the lookbook, just edit this list (files live in public/images/opt).
const LOOKS = [
  { src: `${base}images/opt/hero.webp`, alt: 'Natural Linen and Baby Blue linen shirts' },
  { src: `${base}images/opt/1N-v2.webp`, alt: 'Natural Linen shirt — front' },
  { src: `${base}images/opt/1B-v2.webp`, alt: 'Baby Blue linen shirt — front' },
  { src: `${base}images/opt/3N-v2.webp`, alt: 'Natural Linen shirt — back' },
  { src: `${base}images/opt/2B-v2.webp`, alt: 'Baby Blue linen shirt — side' },
  { src: `${base}images/opt/4N-v2.webp`, alt: 'Natural Linen shirt — styled with bag' },
];

const Lookbook: React.FC = () => {
  return (
    <div className="page-container" style={{ maxWidth: '1200px' }}>
      <h1 className="page-title" style={{ borderBottom: 'none', textAlign: 'center', marginBottom: '60px' }}>
        Lookbook — Collection 01
      </h1>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '2px', background: 'var(--bd)', border: '1px solid var(--bd)' }}>
        {LOOKS.map((look) => (
          <div key={look.src} style={{ background: 'var(--bg2)', aspectRatio: '3/4', overflow: 'hidden' }}>
            <img
              src={look.src}
              alt={look.alt}
              loading="lazy"
              decoding="async"
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </div>
        ))}
      </div>

      <div style={{ textAlign: 'center', marginTop: '60px' }}>
        <Link to="/shop" className="btn-dk" style={{ textDecoration: 'none', display: 'inline-block' }}>
          Shop Collection
        </Link>
      </div>
    </div>
  );
};

export default Lookbook;
