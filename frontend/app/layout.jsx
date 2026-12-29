import './globals.css';

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Example';

export const metadata = {
  title: `${APP_NAME} - Account Authentication`,
  description: 'Secure email OTP authentication system.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
