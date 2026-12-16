import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export const Footer: React.FC = () => {
  const { isAuthenticated, isStudent } = useAuth();
  const links = [
    { label: 'Hostels', to: '/hostels' },
    { label: 'Rooms and fees', to: '/rooms' },
    ...(isStudent
      ? [
          { label: 'Roommates', to: '/roommates' },
          { label: 'Application', to: '/apply' },
        ]
      : []),
    ...(isAuthenticated
      ? []
      : [
          { label: 'Sign in', to: '/login' },
          { label: 'Activate account', to: '/register' },
        ]),
  ];

  return (
    <footer className="mt-auto bg-campus text-campus-muted">
      <div className="mx-auto flex max-w-[1168px] flex-wrap items-start justify-between gap-x-10 gap-y-5 px-4 py-8 sm:px-6">
        <div className="max-w-[46ch]">
          <p className="font-semibold text-campus-foreground">Lovely Professional University</p>
          <p className="mt-1 text-sm">
            Hostel allocation and roommate matching. Hostel, room and fee records on this site are demonstration data.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6">
            {links.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  className="inline-flex min-h-11 items-center text-sm font-medium text-campus-foreground underline-offset-4 hover:underline"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
};
