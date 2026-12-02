// Single source of truth for Qaroo India Public Limited contact details.
// Import this everywhere contact info is shown instead of hardcoding it,
// so a change (number, email, office) only needs to be made in one place.

export const COMPANY = {
  name: 'Qaroo India Private Limited',
  foundingDate: '2023',
  founders: [
    { name: 'Gobinath', role: 'Founder & CEO' },
    { name: 'Suganya Priya Gobinath', role: "Director & Leadership — World Women's Association Lifetime Achiever (2024)" },
  ],
  email: 'support@qaroo.in',
  phones: ['+91 90439 27967', '+91 90439 97967'],
  primaryPhone: '+91 90439 27967',
  chennaiPhone: '+91 99449 91217',
  // WhatsApp line. Deliberately its own field: it is a different number from
  // primaryPhone, so the floating chat button must not fall back to that.
  whatsapp: '+91 98944 68201',
  offices: [
    {
      id: 'coimbatore-office',
      title: 'Head Office - Coimbatore',
      lines: ['No.3A, 3rd Floor, Sri Ram Towers,', 'Lakshmi Mills Junction, P N Palayam,', 'Coimbatore - 641 037'],
      phone: '',
      // The same address, field by field, for search engines (structured data).
      // Name, address and phone must match the Google Business Profile exactly.
      address: { street: 'No.3A, 3rd Floor, Sri Ram Towers, Lakshmi Mills Junction, P N Palayam', locality: 'Coimbatore', region: 'Tamil Nadu', postalCode: '641037', country: 'IN' },
      landmark: 'Opposite LuLu Hypermarket',
      geo: { latitude: 11.021564, longitude: 77.017198 },
    },
    {
      id: 'chennai-office',
      title: 'Branch Office - Chennai',
      lines: ['No.13/4, Chavadi Street,', 'Pallavaram, Chennai - 600 043'],
      phone: '+91 99449 91217',
      address: { street: 'No.13/4, Chavadi Street, Pallavaram', locality: 'Chennai', region: 'Tamil Nadu', postalCode: '600043', country: 'IN' },
      landmark: '',
      geo: null,
    },
  ],
  hours: { days: 'Monday–Saturday', time: '09:00 AM – 08:00 PM IST' },
  /** Opening hours for structured data (24-hour clock). */
  openingHours: { days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '09:00', closes: '20:00' },
  /** Official profiles. */
  sameAs: [
    'https://www.instagram.com/qarootech/',
    'https://www.facebook.com/qarootech/',
    'https://www.justdial.com/Coimbatore/Qaroo-Technologies-India-Pvt-Ltd-Opp-to-Lulu-Hypermarket-Near-By-Lakshmi-Mills-Signal-Papanaickenpalayam/0422PX422-X422-240210020613-L4C2_BZDET',
  ],
};
