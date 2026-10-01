export function hostPropertyStatus(status: string) {
  const states: Record<string, { label: string; description: string; active: boolean }> = {
    draft: {
      label: "Draft",
      description: "Finish your property before submitting for review.",
      active: false,
    },
    submitted: {
      label: "Pending review",
      description: "StayCo will notify you after review.",
      active: false,
    },
    under_review: {
      label: "Under review",
      description: "StayCo is reviewing your property.",
      active: false,
    },
    changes_requested: {
      label: "Changes requested",
      description: "Update the requested details and resubmit for review.",
      active: false,
    },
    approved: {
      label: "Active",
      description: "Approved by StayCo. Awaiting publication to guests.",
      active: true,
    },
    published: {
      label: "Active",
      description: "Your property is live and visible to guests.",
      active: true,
    },
    suspended: {
      label: "Suspended",
      description: "Your property is not currently visible to guests.",
      active: false,
    },
    rejected: {
      label: "Not approved",
      description: "Review the feedback from StayCo.",
      active: false,
    },
  };
  return (
    states[status] ?? {
      label: status.replace(/_/g, " "),
      description: "Check your property details for the latest status.",
      active: false,
    }
  );
}
