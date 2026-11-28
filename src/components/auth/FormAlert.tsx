/**
 * @file src/components/auth/FormAlert.tsx
 * @description Alert box used above auth forms (danger / success / info) with a bold title and optional detail.
 *              Focusable so a form can move focus to it after a failed submit.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
"use client";

import type { ReactNode, Ref } from "react";

export type FormAlertTone = "danger" | "success" | "info";

export interface FormAlertProps {
  tone: FormAlertTone;
  title: ReactNode;
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
}

export function FormAlert({ tone, title, children, ref }: FormAlertProps) {
  return (
    <div
      ref={ref}
      className={`alert theme-${tone}`}
      role={tone === "danger" ? "alert" : "status"}
      tabIndex={-1}
    >
      <div className="pe-3">
        <div className="d-flex align-items-center gap-2 mb-2">
          {tone === "danger" ? <WarningIcon/> : tone === "success" ? <CheckIcon/> : <InfoIcon/>}
          <h5 className="alert-heading mb-0">{title}</h5>
        </div>
        <p className="fs-sm mb-0">{children}</p>
      </div>
      <button type="button" className="btn-close ms-auto" data-bs-dismiss="alert" aria-label="Close"></button>
    </div>
  );
}

export default FormAlert;

const WarningIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor"
       className="bi bi-exclamation-triangle-fill" viewBox="0 0 16 16">
    <path
      d="M8.982 1.566a1.13 1.13 0 0 0-1.96 0L.165 13.233c-.457.778.091 1.767.98 1.767h13.713c.889 0 1.438-.99.98-1.767zM8 5c.535 0 .954.462.9.995l-.35 3.507a.552.552 0 0 1-1.1 0L7.1 5.995A.905.905 0 0 1 8 5m.002 6a1 1 0 1 1 0 2 1 1 0 0 1 0-2"/>
  </svg>
);

const CheckIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" className="bi bi-check-circle-fill"
       viewBox="0 0 16 16">
    <path
      d="M16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0m-3.97-3.03a.75.75 0 0 0-1.08.022L7.477 9.417 5.384 7.323a.75.75 0 0 0-1.06 1.06L6.97 11.03a.75.75 0 0 0 1.079-.02l3.992-4.99a.75.75 0 0 0-.01-1.05z"/>
  </svg>
);

const InfoIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" className="bi bi-info-circle-fill"
       viewBox="0 0 16 16">
    <path
      d="M8 16A8 8 0 1 0 8 0a8 8 0 0 0 0 16m.93-9.412-1 4.705c-.07.34.029.533.304.533.194 0 .487-.07.686-.246l-.088.416c-.287.346-.92.598-1.465.598-.703 0-1.002-.422-.808-1.319l.738-3.468c.064-.293.006-.399-.287-.47l-.451-.081.082-.381 2.29-.287zM8 5.5a1 1 0 1 1 0-2 1 1 0 0 1 0 2"/>
  </svg>
);
