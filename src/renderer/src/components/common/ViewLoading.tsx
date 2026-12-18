import React from 'react'

/** Thin sliding bar shown while a lazily loaded screen arrives. */
export const ViewLoading: React.FC = () => (
  <div className="view-loading" role="progressbar" aria-label="Loading">
    <i />
  </div>
)
