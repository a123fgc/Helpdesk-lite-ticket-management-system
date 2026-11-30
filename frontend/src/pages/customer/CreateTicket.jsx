import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/common/PageHeader';
import TicketForm from '../../components/tickets/TicketForm';
import { ticketsApi } from '../../api/endpoints';

export default function CreateTicket() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(formData) {
    setError('');
    setBusy(true);
    try {
      const response = await ticketsApi.create(formData);
      navigate(`/customer/tickets/${response.data.id}`);
    } catch (apiError) {
      setError(apiError.response?.data?.error || 'Could not create ticket');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          eyebrow="We’re here to help"
          title="Create a support request"
          description="Share a few details so our team can get to the right solution faster."
        />
        <TicketForm onSubmit={onSubmit} busy={busy} error={error} />
      </div>
    </Layout>
  );
}
