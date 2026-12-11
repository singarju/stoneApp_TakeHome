import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { getJob } from '../api';
import { CounterEditor } from '../components/CounterEditor';

export function JobPage() {
  const id = Number(useParams().id);
  const { data: job, error } = useQuery({ queryKey: ['jobs', id], queryFn: () => getJob(id) });

  if (error) return <p className="errors">{error.message} <Link to="/">Back to jobs</Link></p>;
  if (!job) return <p>Loading…</p>;

  return (
    <>
      <h1>{job.customerName}</h1>
      <CounterEditor key={job.id} job={job} />
    </>
  );
}
