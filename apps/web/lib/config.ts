export const site = {
  name: process.env.NEXT_PUBLIC_PRODUCT_NAME || 'USA Goals',
  title: process.env.NEXT_PUBLIC_SITE_TITLE || 'USA Goals | Follow federal priorities',
  description:
    process.env.NEXT_PUBLIC_SITE_DESCRIPTION ||
    'Follow federal agencies, strategies and objectives in a personalized feed.',
  url: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
};
export const routes = {
  welcome: '/',
  explore: '/explore',
  feed: '/home',
  following: '/home/following',
  profile: '/home/settings',
  interests: '/onboarding',
  signIn: '/auth/sign-in',
  signUp: '/auth/sign-up',
};
export const navigation = [
  { href: routes.feed, label: 'For You' },
  { href: routes.explore, label: 'Explore' },
  { href: routes.following, label: 'Following' },
];
export const features = {
  sampleFeed: process.env.NEXT_PUBLIC_ENABLE_SAMPLE_FEED !== 'false',
} as const;
