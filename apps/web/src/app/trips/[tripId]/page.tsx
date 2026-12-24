import { TripDetail } from './_components/TripDetail';

interface TripPageProps {
  params: Promise<{ tripId: string }>;
}

const TripPage = async ({ params }: TripPageProps) => {
  const { tripId } = await params;

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4">
      <TripDetail key={tripId} tripId={tripId} />
    </section>
  );
};

export default TripPage;
