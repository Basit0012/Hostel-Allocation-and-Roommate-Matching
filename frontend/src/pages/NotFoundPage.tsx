import React from 'react';
import { ButtonLink } from '../components/common/Button';
import { Page, PageHeader } from '../components/layout/Page';

export const NotFoundPage: React.FC = () => (
  <Page title="Page not found">
    <PageHeader title="This page does not exist" description="The address may be old or mistyped." />
    <div className="flex flex-wrap gap-3">
      <ButtonLink to="/">Go to the home page</ButtonLink>
      <ButtonLink to="/hostels" variant="secondary">
        Browse hostels
      </ButtonLink>
    </div>
  </Page>
);
