import LocalizedCourseDetailsPage from "@/components/LocalizedCourseDetailsPage";

export default async function CourseDetailsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return <LocalizedCourseDetailsPage slug={slug} />;
}