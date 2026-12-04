import { useRef } from "react";
import DatePickerComponent from "./DatePickerComponent.jsx";
import CreateButtonComponent from "./CreateButtonComponent.jsx";
import { useFilterMenu } from "../utils/useFilterMenu.js";
import MobileBackButtonComponent from "./MobileBackButtonComponent.jsx";

function ProjectFilterComponent({ filters = {}, onFilterChange,
  onClearAll, options = {}, isMobile, buttonOnCreated, canEdit }) {

  const { users = [] } = options;

  const {
    isMainOpen,
    activeSubMenu,
    toggleMainFilter,
    toggleSubMenu,
    closeSubMenu,
  } = useFilterMenu();

  const filterRef = useRef(null);

  const selectedBeforeDate = filters.createdBefore ? new Date(filters.createdBefore) : null;
  const selectedAfterDate = filters.createdAfter ? new Date(filters.createdAfter) : null;

  const iconSize = isMobile ? 34 : 24;

  const hasActiveFilters = Boolean(
    filters.projectText ||
    filters.createdById ||
    filters.createdBefore ||
    filters.createdAfter
  );

  const filterOptionsContent = (
    <div className="filter-options card">
      <div className={`created-by-container ${activeSubMenu === 'creator' ? 'open' : ''}`}>
        <button type="button" className="created-by-filter"
          onClick={() => toggleSubMenu('creator')}>
          Creator
        </button>
        <div className="created-by-options">
          <MobileBackButtonComponent isMobile={isMobile} onClick={closeSubMenu}/>
          <button type="button" className="created-by-option no-option"
            onClick={() => onFilterChange({ createdById: "" })}>
            Clear
          </button>
          {users.map(u => (
            <button key={u.id} type="button"
              className={u.id === filters.createdById ? "created-by-option active" : "created-by-option"}
              onClick={() => onFilterChange({ createdById: u.id })}>
              {u.firstName} {u.lastName}
            </button>
          ))}
        </div>
      </div>

      <div className={`created-date-container ${activeSubMenu === 'createdDate' ? 'open' : ''}`}>
        <button type="button" className="created-date-filter"
          onClick={() => toggleSubMenu('createdDate')}>
          Created
        </button>
        <div className="created-date-options">
          <MobileBackButtonComponent isMobile={isMobile} onClick={closeSubMenu}/>
          <button type="button" className="created-date-option no-option"
            onClick={() => onFilterChange({ createdBefore: "", createdAfter: "" })}>
            Clear
          </button>
          <DatePickerComponent label="created-before"
            selected={selectedBeforeDate && !isNaN(selectedBeforeDate.getTime()) ? selectedBeforeDate : null}
            onChange={(date) => onFilterChange({ createdBefore: date ? date.toISOString() : "" })}
          />
          <DatePickerComponent label="created-after"
            selected={selectedAfterDate && !isNaN(selectedAfterDate.getTime()) ? selectedAfterDate : null}
            onChange={(date) => onFilterChange({ createdAfter: date ? date.toISOString() : "" })}
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="projects-filter" ref={filterRef}>
      <div className="separate-filters">
        <div className={`filter-button-container ${isMainOpen ? 'open' : ''}`}>
          <button type="button" className="filter-button" onClick={toggleMainFilter}>
            Filter
          </button>
          {isMainOpen && (
            isMobile ? (
              <div className="modal-overlay">
                {filterOptionsContent}
              </div>
            ) : (
              filterOptionsContent
            )
          )}
        </div>

        <input className="text-filter" name="text-filter"
          placeholder="Search" value={filters.projectText || ""}
          onChange={(e) => onFilterChange({ projectText: e.target.value })}
        />

        <div className="clear-all-container">
          <button type="button" onClick={onClearAll}
            className={`clear-filter ${!hasActiveFilters ? "no-filters" : ""}`}>
            Clear All
          </button>
        </div>
      </div>

      {canEdit && (
        <CreateButtonComponent isMobile={isMobile}
          type="project" onCreated={buttonOnCreated}
        />
      )}
    </div>
  );
}

export default ProjectFilterComponent;