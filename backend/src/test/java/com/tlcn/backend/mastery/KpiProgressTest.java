package com.tlcn.backend.mastery;

import com.tlcn.backend.academic.entity.*;
import com.tlcn.backend.assessment.dto.AnswerRequest;
import com.tlcn.backend.assessment.entity.*;
import com.tlcn.backend.assessment.service.AttemptService;
import com.tlcn.backend.classroom.entity.Classroom;
import com.tlcn.backend.exercise.entity.StepExercise;
import com.tlcn.backend.learningpath.entity.*;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.Student;
import com.tlcn.backend.user.entity.Teacher;
import jakarta.persistence.EntityManager;
import java.nio.file.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest(properties={
    "spring.datasource.url=jdbc:h2:mem:progress;MODE=MySQL;DB_CLOSE_DELAY=-1",
    "spring.jpa.hibernate.ddl-auto=create-drop","spring.sql.init.mode=never","spring.flyway.enabled=false"
})
@ActiveProfiles("test")
@EnabledIfSystemProperty(named="kpi.progress",matches="true")
class KpiProgressTest {
    @Autowired TransactionTemplate tx;
    @Autowired EntityManager em;
    @Autowired AttemptService attempts;
    UserSummary actor;
    Long room, path, step;
    List<Long> questions;

    void setup(String[] c) {
        Teacher t=new Teacher();
        t.setFullName("T"+c[0]);
        t.setEmail("t"+c[0]+"@example.invalid");
        t.setPassword(UUID.randomUUID().toString());
        em.persist(t);
        var classroom=new Classroom("2A-"+c[0],"2026-2027",t);
        em.persist(classroom);
        room=classroom.getId();
        var s=new Student();
        s.setFullName(c[0]);
        s.setEmail(c[0]+"@example.invalid");
        s.setClassroom(classroom);
        s.setPassword(UUID.randomUUID().toString());
        em.persist(s);
        actor=UserSummary.from(s);
        var subject=new Subject("Toán 2 "+c[0]);
        em.persist(subject);
        var topic=new Topic("Phép tính",subject);
        em.persist(topic);
        var p=new LearningPath();
        p.setClassroom(classroom);
        p.setStudent(s);
        em.persist(p);
        path=p.getId();
        questions=new ArrayList<>();
        for(int i=0;i<Integer.parseInt(c[1]);i++) {
            var lesson=new Lesson(List.of("Cộng","Trừ","Nhân").get(i),null,topic);
            em.persist(lesson);
            var st=new LearningStep();
            st.setPath(p);
            st.setLesson(lesson);
            st.setStepOrder(i+1);
            st.setStatus(i==0?LearningStepStatus.IN_PROGRESS:LearningStepStatus.LOCKED);
            em.persist(st);
            if(i!=0) continue;
            step=st.getId();
            for(int n=1;n<=Integer.parseInt(c[2]);n++) {
                var q=new ShortAnswerQuestion();
                q.setContent(n+" + 9 = ?");
                q.setCorrectAnswer(String.valueOf(n+9));
                q.setDifficulty(Difficulty.EASY);
                q.setScore(1.0);
                q.setLesson(lesson);
                q.setApprovalStatus(ApprovalStatus.APPROVED);
                em.persist(q);
                questions.add(q.getId());
                var e=new StepExercise();
                e.setQuestion(q);
                e.setStep(st);
                em.persist(e);
            }
        }
    }

    Long submit(String correct) {
        var id=attempts.startExercise(step,actor).getId();
        for(int i=0;i<questions.size();i++) {
            var value=i<Integer.parseInt(correct)?String.valueOf(10+i):"0";
            attempts.saveAnswer(id,new AnswerRequest(questions.get(i),null,null,value),actor);
        }
        return attempts.submit(id,actor).getId();
    }

    String states() {
        var p=em.find(LearningPath.class,path);
        StringBuilder result=new StringBuilder();
        p.getSteps().stream().sorted(Comparator.comparing(LearningStep::getStepOrder))
                .forEach(s->result.append(s.getStatus().name().charAt(0)));
        return result+","+p.getStatus();
    }

    String observe(String[] c,String prior,String before,Long id) {
        var a=em.find(AssessmentAttempt.class,id);
        var r=a.getPracticeResult();
        String actual=states();
        boolean scope=a.getStatus()==AttemptStatus.SUBMITTED && a.getStudent().getId().equals(actor.id())
                && a.getClassroom().getId().equals(room) && a.getLearningStep().getId().equals(step);
        boolean ok=scope && actual.equals(c[8]+","+c[9]);
        return String.join(",",c[0],actor.id().toString(),room.toString(),path.toString(),step.toString(),prior,
                id.toString(),before,c[7],c[8],c[9],actual,String.valueOf(r.attemptScore()),String.valueOf(r.masteryScore()),
                String.valueOf(r.evidenceCount()),String.valueOf(r.distinctQuestionCount()),String.valueOf(r.gapStatus()),
                Objects.toString(r.blockers(),"").replace(',','|'),String.valueOf(scope),ok?"PASS":"FAIL");
    }

    @Test void progression() throws Exception {
        var manifest=Files.readAllLines(Path.of("../docs/evidence/kpi/2026-12-22-f60651e-v2/progress-manifest.csv"));
        var out=Path.of("target/progress-"+System.currentTimeMillis()+".csv");
        Files.writeString(out,"case_id,student_id,class_id,path_id,step_id,prior_id,attempt_id,before_steps,before_path,"
                +"decision,expected_steps,expected_path,actual_steps,actual_path,score,mastery,evidence,distinct_questions,"
                +"gap,blockers,scope_ok,status\n",StandardOpenOption.CREATE_NEW);
        int passed=0;
        for(String line:manifest.subList(1,manifest.size())) {
            String[] c=line.split(",");
            String row;
            String phase="setup";
            try {
                tx.executeWithoutResult(t->setup(c));
                String prior=c[3].equals("-")?"-":submit(c[3]).toString();
                String before=tx.execute(t->states());
                if(!before.equals("I"+"L".repeat(Integer.parseInt(c[1])-1)+",ACTIVE"))
                    throw new IllegalStateException("Unexpected initial state");
                phase="submission";
                Long id=submit(c[4]);
                phase="observation";
                row=tx.execute(t->observe(c,prior,before,id));
                if(row.endsWith(",PASS")) passed++;
            } catch(RuntimeException e) {
                row=c[0]+",".repeat(19)+phase+"-"+e.getClass().getSimpleName()+",false,"
                        +(phase.equals("submission")?"FAIL":"BLOCKED");
            }
            Files.writeString(out,row+"\n",StandardOpenOption.APPEND);
        }
        org.junit.jupiter.api.Assertions.assertEquals(20,passed);
    }
}
