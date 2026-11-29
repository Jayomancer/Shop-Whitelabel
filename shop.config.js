// Everything that identifies one shop. Edit this file for each new shop, then deploy.
// Text values must not contain " < > \ ` characters.
export default {
  shopName: 'Maxcyn Finds',
  shortName: 'Maxcyn Finds',
  tagline: 'Buy, sell, discover',
  city: 'Your City',
  address: '',
  phone: '',
  logo: '/assets/logo.png',
  appIcon: '/assets/icon-192.png',
  // Large picture used on the landing page.
  heroImage: '/assets/hero.jpg',
  // Brand colors (6-digit hex). The whole app is recolored from these five.
  theme: {
    primary: '#2D4A80', // buttons, links, active tabs
    primaryDark: '#1F2F52', // headings, dark panels
    secondary: '#6FA8DC', // highlights, dark-mode text
    accent: '#F2B22A', // call-to-action, markers
    soft: '#B5D8EE', // sky backgrounds
  },
  // Rounded Google Font used for headings.
  headingFont: 'Fredoka',
  // Starting product categories (staff can change them in Settings).
  categories: ['Phones', 'Laptops', 'Computer Parts', 'Accessories', 'Collectibles'],
  messenger: '',
  facebook: '',
  mapUrl: '',
  mapQuery: '',
  siteUrl: 'https://shop-whitelabel.vercel.app',
  // Staff who type a username instead of an email get this added to it.
  usernameDomain: '@shop.local',
  // Public values only. Never put a service_role or sb_secret_ key here.
  supabaseUrl: 'https://jsbrwxmkwbraysoxyctj.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzYnJ3eG1rd2JyYXlzb3h5Y3RqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5Mzk1MjMsImV4cCI6MjExMTUxNTUyM30.5sU9fz5hD2CqVW-e2Si56wswM2xtaR8dtCP3CC9LUDw',
};
