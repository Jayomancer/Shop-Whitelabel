import type { ShopConfig } from '../../src/core/shop';

const shop: ShopConfig = {
  name: 'Maxcyn Finds',
  tagline: 'Buy, sell, discover',
  logo: '/assets/logo.png',
  appIcon: '/assets/icon-192.png',
  heroImage: '/assets/hero.jpg',
  theme: {
    primary: '#2D4A80',
    primaryDark: '#1F2F52',
    secondary: '#6FA8DC',
    accent: '#F2B22A',
    soft: '#B5D8EE',
  },
  headingFont: 'Fredoka',
  currency: 'PHP',
  locale: 'en-PH',
  categories: ['Phones', 'Laptops', 'Computer Parts', 'Accessories', 'Collectibles'],
  usernameDomain: '@shop.local',
  // Public values only. Row-level security in the database protects the data.
  supabase: {
    url: 'https://jsbrwxmkwbraysoxyctj.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzYnJ3eG1rd2JyYXlzb3h5Y3RqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5Mzk1MjMsImV4cCI6MjExMTUxNTUyM30.5sU9fz5hD2CqVW-e2Si56wswM2xtaR8dtCP3CC9LUDw',
  },
};

export default shop;
