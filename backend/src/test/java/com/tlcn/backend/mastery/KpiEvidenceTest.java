package com.tlcn.backend.mastery;

import com.tlcn.backend.academic.entity.*;
import com.tlcn.backend.assessment.dto.AnswerRequest;
import com.tlcn.backend.assessment.entity.*;
import com.tlcn.backend.assessment.service.AttemptService;
import com.tlcn.backend.classroom.entity.Classroom;
import com.tlcn.backend.learningpath.entity.*;
import com.tlcn.backend.learningpath.generation.LearningPathOrderer;
import com.tlcn.backend.learningpath.service.LearningPathService;
import com.tlcn.backend.mastery.entity.*;
import com.tlcn.backend.mastery.repository.*;
import com.tlcn.backend.notification.NotificationService;
import com.tlcn.backend.user.dto.UserSummary;
import com.tlcn.backend.user.entity.Student;
import com.tlcn.backend.user.entity.Teacher;
import jakarta.persistence.EntityManager;
import java.io.*;
import java.nio.file.*;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:kpi;MODE=MySQL;DB_CLOSE_DELAY=-1",
    "spring.flyway.enabled=false", "spring.sql.init.mode=never", "spring.jpa.hibernate.ddl-auto=create-drop"
})
@ActiveProfiles("test")
@EnabledIfSystemProperty(named="kpi.run", matches="true")
class KpiEvidenceTest {
    @Autowired EntityManager em;
    @Autowired AttemptService attempts;
    @Autowired LearningPathService paths;
    @Autowired KnowledgeMasteryRepository records;
    @Autowired MasteryHistoryRepository histories;
    @Autowired KnowledgeGapRepository gaps;
    @Autowired TransactionTemplate tx;
    @MockitoBean LearningPathOrderer orderer;
    @MockitoBean NotificationService notifications;

    final Path out = Path.of("target/kpi-" + System.currentTimeMillis());
    final Map<String,UserSummary> students = new HashMap<>();
    final List<Long> lessons = new ArrayList<>(), questions = new ArrayList<>(), choices = new ArrayList<>();
    UserSummary teacher;
    Long room, exam;
    int errors;

    void row(String name, Object... fields) {
        String line = String.join(",", Arrays.stream(fields).map(String::valueOf).toList());
        try {
            Files.writeString(out.resolve(name+".csv"), line+"\n", StandardOpenOption.APPEND, StandardOpenOption.CREATE);
        } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    void seed() {
        Teacher t = new Teacher();
        t.setFullName("T");
        t.setPassword(UUID.randomUUID().toString());
        t.setEmail("t@example.invalid");
        em.persist(t);
        teacher = UserSummary.from(t);
        Classroom c = new Classroom("2A","2026-2027",t);
        em.persist(c);
        room = c.getId();
        for (int i=1;i<=10;i++) {
            Student s = new Student();
            s.setFullName("S"+i);
            s.setEmail("s"+i+"@example.invalid");
            s.setPassword(UUID.randomUUID().toString());
            s.setClassroom(c);
            em.persist(s);
            students.put("S"+i, UserSummary.from(s));
        }
        Subject subject = new Subject("Toán lớp 2");
        em.persist(subject);
        Topic topic = new Topic("Phép tính",subject);
        em.persist(topic);
        for (String name : List.of("Cộng","Trừ","Nhân","Chia")) {
            Lesson l = new Lesson(name,null,topic);
            em.persist(l);
            lessons.add(l.getId());
        }
        Assessment a = new Assessment();
        a.setTeacher(t);
        a.setClassrooms(List.of(c));
        a.setType(AssessmentType.DIAGNOSTIC);
        a.setTitle("Toán 2");
        a.setPublished(true);
        MultipleChoiceQuestion mc = new MultipleChoiceQuestion();
        mc.setContent("Chọn tất cả phép tính bằng 10");
        mc.setAllowMultiple(true);
        List<Option> opts = new ArrayList<>();
        for (String label : List.of("3+7","4+6","5+6","2+7")) {
            Option o = new Option();
            o.setName(label);
            o.setCorrect(opts.size()<2);
            o.setDisplayOrder(opts.size());
            opts.add(o);
        }
        mc.setOptions(opts);
        FillBlankQuestion f = new FillBlankQuestion();
        f.setContent("6+5 = ___ và 7+5 = ___");
        List<Blank> blanks = new ArrayList<>();
        for (String value : List.of("11","12")) {
            Blank b = new Blank();
            b.setPosition(blanks.size());
            b.setCorrectAnswer(value);
            blanks.add(b);
        }
        f.setBlanks(blanks);
        List<Question> qs = new ArrayList<>(List.of(mc,f));
        for (String pair : List.of("3+9=12","4+9=13","5+9=14","6+9=15","7+9=16","8+9=17",
                "18-9=9","2×4=8","10÷2=5")) {
            ShortAnswerQuestion q = new ShortAnswerQuestion();
            q.setContent(pair.split("=")[0]+" = ?");
            q.setCorrectAnswer(pair.split("=")[1]);
            qs.add(q);
        }
        for (int i=0;i<qs.size();i++) {
            Question q = qs.get(i);
            q.setScore(i==0?2.0:i==1?3.0:1.0);
            q.setLesson(em.find(Lesson.class, lessons.get(Math.max(0,i-7))));
            q.setDifficulty(Difficulty.EASY);
            q.setApprovalStatus(ApprovalStatus.APPROVED);
            em.persist(q);
            questions.add(q.getId());
        }
        a.setQuestions(qs);
        em.persist(a);
        exam = a.getId();
        opts.forEach(o -> choices.add(o.getId()));
    }

    Long answer(UserSummary actor, String pattern) {
        Long id = attempts.start(exam,actor).getId();
        String[] values = {"","","12","13","14","15","16","17","9","8","5"};
        for (int i=0;i<11;i++) {
            char x = pattern.charAt(i);
            boolean ok = x=='1';
            attempts.saveAnswer(id,new AnswerRequest(questions.get(i),
                    i==0 ? choices.subList(0,ok?2:1) : null,
                    i==1 ? List.of(ok||x=='p'?"11":"0",ok?"12":"0") : null,
                    i<2 ? null : ok?values[i]:x=='-'?" ":"0"),actor);
        }
        return id;
    }

    String status(boolean ok) {
        if (!ok) errors++;
        return ok?"PASS":"FAIL";
    }

    void grade(String[] c, Long id) {
        AssessmentAttempt a = em.find(AssessmentAttempt.class,id);
        String[] expected = c[4].split("\\|");
        boolean match = a.getAnswers().size()==11 && a.getAssignedQuestions().size()==11;
        StringJoiner scores = new StringJoiner("|");
        StringBuilder flags = new StringBuilder();
        for (int i=0;i<11;i++) {
            Long q = questions.get(i);
            var ans = a.getAnswers().stream().filter(v -> q.equals(v.getQuestion().getId())).findFirst().orElse(null);
            scores.add(ans==null?"missing":String.valueOf(ans.getAwardedScore()));
            flags.append(ans==null?'?':ans.isCorrect()?'1':'0');
            match &= ans!=null && Objects.equals(ans.getAwardedScore(),Double.valueOf(expected[i]))
                    && ans.isCorrect()==(c[3].charAt(i)=='1');
        }
        row("kpi01-grading",c[0],id,"MC|FILL|SHORT",c[5],a.totalScore(),c[4],scores,c[3],flags,match,
                status(match && a.getStatus()==AttemptStatus.SUBMITTED && a.totalScore()==Double.parseDouble(c[5])));
    }

    KnowledgeMastery record(Long sid, Long lesson) {
        return records.findByStudentIdAndLessonIdAndClassroomId(sid,lesson,room).orElse(null);
    }

    String snapshot(Long sid, String[] c, Long id) {
        StringJoiner snapshot = new StringJoiner("|");
        int updated = 0;
        for (int i=0;i<4;i++) {
            KnowledgeMastery m = record(sid,lessons.get(i));
            if (m==null) { snapshot.add("-"); continue; }
            var h = histories.findByMasteryIdOrderByRecordedAtAsc(m.getId());
            var source = "ASSESSMENT_"+id;
            double ref = i==0?Double.parseDouble(c[6]):c[3].charAt(7+i)=='1'?100:0;
            boolean traced = h.stream().filter(x -> source.equals(x.getTriggerSource())
                    && Objects.equals(x.getNewScore(),ref)).count()==1;
            if (traced && h.size()==Integer.parseInt(c[2]) && Objects.equals(m.getMasteryScore(),ref)) updated++;
            snapshot.add(m.getId()+":"+m.getMasteryScore()+":"+h.size()+":"+h.getLast().getTriggerSource());
        }
        return updated+","+snapshot;
    }

    void gap(String[] c, Long sid, Long id) {
        Long lesson = lessons.getFirst();
        var g = gaps.findByStudentIdAndLessonIdAndClassroomId(sid,lesson,room).orElse(null);
        String actual = g==null?"NONE":g.getStatus().name();
        var m = record(sid,lesson);
        Double score = m==null?null:m.getMasteryScore();
        row("kpi03-knowledge-gap",c[0],id,c[1],"2A","L1",c[3].substring(0,8),c[6],score,c[7],actual,
                g==null?"-":g.getPriority(),status(c[7].equals(actual) && Objects.equals(score,Double.valueOf(c[6]))));
    }

    void path(String[] c, Long sid) {
        Map<Long,Long> open = new LinkedHashMap<>();
        for (var g : gaps.findByStudentIdAndClassroomId(sid,room)) {
            Long lesson = g.getLesson().getId();
            row("before-path",c[0],c[1],"2A",g.getId(),"L"+(1+lessons.indexOf(lesson)),g.getStatus(),g.getPriority());
            if (g.getStatus()==GapStatus.IDENTIFIED || g.getStatus()==GapStatus.IN_REMEDIATION)
                open.put(lesson,g.getId());
        }
        if (!open.keySet().equals(new HashSet<>(lessons))) errors++;
        Map<Long,Long> steps = new HashMap<>();
        Long pathId = null;
        String note = "-";
        try {
            pathId = paths.generate(sid,room,teacher).getId();
            Long key = pathId;
            tx.executeWithoutResult(t -> {
                var p = em.find(LearningPath.class,key);
                if (!p.getStudent().getId().equals(sid) || !p.getClassroom().getId().equals(room)
                        || p.getStatus()!=LearningPathStatus.ACTIVE) return;
                for (var s : p.getSteps()) {
                    Long lesson = s.getLesson().getId();
                    row("steps",c[0],c[1],"2A",key,p.getStatus(),s.getId(),"L"+(1+lessons.indexOf(lesson)),s.getStatus());
                    if (s.getStatus()==LearningStepStatus.IN_PROGRESS || s.getStatus()==LearningStepStatus.LOCKED)
                        steps.putIfAbsent(lesson,s.getId());
                }
            });
        } catch (RuntimeException e) {
            note = e.getClass().getSimpleName();
            steps.clear();
        }
        for (var lesson : open.keySet()) {
            boolean ok = steps.containsKey(lesson);
            row("kpi04-learning-path",c[0]+"-L"+(1+lessons.indexOf(lesson)),c[1],"2A",open.get(lesson),
                    "L"+(1+lessons.indexOf(lesson)),pathId,steps.get(lesson),ok,status(ok),note);
        }
    }

    void check(String[] c,String phase,Runnable action) {
        try { action.run(); }
        catch (RuntimeException e) {
            errors++;
            row("errors",c[0],phase,e.getClass().getSimpleName(),e.getStackTrace()[0].getLineNumber());
        }
    }

    @Test void measure() throws IOException {
        var lines = Files.readAllLines(Path.of("../docs/evidence/kpi/2026-12-22-f60651e-v2/manifest.csv"));
        Files.createDirectory(out);
        row("kpi01-grading","case_id,attempt_id,question_types,expected_score,actual_score,expected_points,actual_points,inputs,actual_flags,question_results_match,status");
        row("kpi02-mastery-update","case_id,attempt_id,student_code,class_code,expected_lessons,updated_lessons,after,before,submitted_at,observed_at,duration_ms,status");
        row("kpi03-knowledge-gap","case_id,attempt_id,student_code,class_code,lesson_code,inputs,expected_M,actual_M,expected_gap,actual_gap,priority,status");
        row("kpi04-learning-path","case_id,student_code,class_code,gap_id,lesson_code,path_id,matching_step_id,covered,status,note");
        row("before-path","case_id,student,class,gap_id,lesson,status,priority");
        row("steps","case_id,student,class,path_id,path_status,step_id,lesson,status");
        tx.executeWithoutResult(t -> seed());
        for (String line : lines.subList(1,lines.size())) {
            String[] c = line.split(",");
            var user = students.get(c[1]);
            Long sid = user.id();
            check(c,"submit",() -> {
                Long id = answer(user,c[3]);
                String before = snapshot(sid,c,id).split(",")[1];
                long start = System.nanoTime();
                var submitted = attempts.submit(id,user);
                check(c,"profile",() -> {
                    String after = snapshot(sid,c,id);
                    row("kpi02-mastery-update",c[0],id,c[1],"2A","L1|L2|L3|L4",after,before,
                            submitted.getSubmittedAt(),Instant.now(),(System.nanoTime()-start)/1000000,status(after.startsWith("4,")));
                });
                check(c,"grade",() -> tx.executeWithoutResult(t -> grade(c,id)));
                check(c,"gap",() -> gap(c,sid,id));
            });
            if (!c[8].equals("-")) check(c,"path",() -> path(c,sid));
        }
        org.junit.jupiter.api.Assertions.assertEquals(0,errors);
    }
}
