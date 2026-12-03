import { describe, expect, it, vi } from "vitest";
import { project, team, teamMember } from "@/db/engagement/schema";
import { user } from "@/db/auth/schema";
import { useTestDatabase } from "../../helpers/db";
import {
  getSupervisorTeams,
  getTeamStudents,
} from "@/lib/s2/team-repository";
import { db } from "@/db/client";

const ARGON2_HASH = "$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHQ$aGFzaGhhc2hoYXNoaGFzaA";

vi.mock("@/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db/client")>();

  return {
    ...actual,
    db: vi.fn(),
  };
});

describe("S2 team repository", () => {
  const engagement = useTestDatabase("engagement");
  const auth = useTestDatabase("auth");

  it("retrieves teams assigned to a supervisor", async () => {
    vi.mocked(db).mockReturnValue(engagement.db);

    const supervisorId = "00000000-0000-4000-8000-000000000101";

    const [testProject] = await engagement.db
      .insert(project)
      .values({
        name: "Test Project",
      })
      .returning();

    const [assignedTeam] = await engagement.db
      .insert(team)
      .values({
        projectId: testProject.id,
        name: "Team 9",
      })
      .returning();

    await engagement.db.insert(team).values({
      projectId: testProject.id,
      name: "Team 10",
    });

    await engagement.db.insert(teamMember).values({
      teamId: assignedTeam.id,
      userId: supervisorId,
    });

    const teams = await getSupervisorTeams(supervisorId);

    expect(teams).toHaveLength(1);

    expect(teams[0]).toMatchObject({
      teamId: assignedTeam.id,
      teamName: "Team 9",
      projectId: testProject.id,
    });
  });

  it("retrieves only students belonging to the selected team", async () => {
    vi.mocked(db).mockImplementation((name) => {
      if (name === "engagement") {
        return engagement.db;
      }

      if (name === "auth") {
        return auth.db;
      }

      throw new Error("Unexpected database");
    });

    const [testProject] = await engagement.db
      .insert(project)
      .values({
        name: "Test Project",
      })
      .returning();

    const [assignedTeam, otherTeam] = await engagement.db
      .insert(team)
      .values([
        {
          projectId: testProject.id,
          name: "Team 9",
        },
        {
          projectId: testProject.id,
          name: "Team 10",
        },
      ])
      .returning();

    const [student, supervisor, otherStudent] = await auth.db
      .insert(user)
      .values([
        {
          email: "student@example.ac.uk",
          displayName: "Test Student",
          role: "student",
          passwordHash: ARGON2_HASH,
        },
        {
          email: "supervisor@example.ac.uk",
          displayName: "Test Supervisor",
          role: "supervisor",
          passwordHash: ARGON2_HASH,
        },
        {
          email: "other@example.ac.uk",
          displayName: "Other Student",
          role: "student",
          passwordHash: ARGON2_HASH,
        },
      ])
      .returning();

    await engagement.db.insert(teamMember).values([
      {
        teamId: assignedTeam.id,
        userId: student.id,
      },
      {
        teamId: assignedTeam.id,
        userId: supervisor.id,
      },
      {
        teamId: otherTeam.id,
        userId: otherStudent.id,
      },
    ]);

    const students = await getTeamStudents(assignedTeam.id);

    expect(students).toHaveLength(1);

    expect(students[0]).toMatchObject({
      studentId: student.id,
      studentName: "Test Student",
    });
  });
});