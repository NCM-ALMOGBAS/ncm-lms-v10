const express=require('express'),fs=require('fs'),path=require('path'),multer=require('multer'),nodemailer=require('nodemailer');
const app=express(),PORT=process.env.PORT||10000,DB=path.join(__dirname,'data','db.json');
fs.mkdirSync(path.join(__dirname,'data'),{recursive:true});fs.mkdirSync(path.join(__dirname,'public','uploads'),{recursive:true});
app.use(express.json({limit:'10mb'}));app.use(express.urlencoded({extended:true}));app.use(express.static(path.join(__dirname,'public')));
const upload=multer({dest:path.join(__dirname,'public','uploads')});
function db(){return JSON.parse(fs.readFileSync(DB,'utf8'))} function save(d){fs.writeFileSync(DB,JSON.stringify(d,null,2),'utf8')} function id(p){return p+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function role(req){return req.headers['x-role']||''} function auth(req,res,next){if(!role(req)) return res.status(401).json({error:'غير مصرح'}); next()}
async function mail(to,subject,text){let d=db(); let ok=false,err=''; if(process.env.SMTP_HOST&&process.env.SMTP_USER&&process.env.SMTP_PASS){try{let t=nodemailer.createTransport({host:process.env.SMTP_HOST,port:+(process.env.SMTP_PORT||587),secure:false,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}}); await t.sendMail({from:process.env.SMTP_FROM||process.env.SMTP_USER,to,subject,text}); ok=true}catch(e){err=e.message}} d.mailLog.unshift({id:id('mail'),to,subject,text,ok,err,date:new Date().toISOString()}); save(d); return {ok,err}}
app.post('/api/login',(req,res)=>{const {role,password}=req.body; const m={admin:process.env.ADMIN_PASSWORD||'NCM@2026',hr:process.env.HR_PASSWORD||'HR@2026',trainer:process.env.TRAINER_PASSWORD||'Trainer@2026'}; if(m[role]===password) res.json({ok:true,role}); else res.status(401).json({error:'كلمة المرور غير صحيحة'});});
app.get('/api/db',(req,res)=>res.json(db())); app.post('/api/db',auth,(req,res)=>{save(req.body);res.json({ok:true})});
app.post('/api/settings',auth,(req,res)=>{let d=db();d.settings={...d.settings,...req.body};save(d);res.json(d.settings)});
app.post('/api/password',auth,(req,res)=>{const {current,next,role}=req.body; const m={admin:process.env.ADMIN_PASSWORD||'NCM@2026',hr:process.env.HR_PASSWORD||'HR@2026',trainer:process.env.TRAINER_PASSWORD||'Trainer@2026'}; if(m[role||req.headers['x-role']]!==current)return res.status(400).json({error:'كلمة المرور الحالية غير صحيحة في النسخة السحابية عدل Environment Variables لتثبيتها'}); res.json({ok:true,note:'للتغيير الدائم على Render أضف Environment Variable'});});
app.post('/api/upload',upload.single('file'),(req,res)=>{if(!req.file)return res.status(400).json({error:'لم يتم رفع ملف'});let ext=path.extname(req.file.originalname);let n=req.file.filename+ext;fs.renameSync(req.file.path,path.join(__dirname,'public','uploads',n));res.json({url:'/uploads/'+n,name:req.file.originalname})});
app.post('/api/courses',auth,(req,res)=>{let d=db();let c={id:id('course'),active:true,certActive:true,attachments:[],...req.body};d.courses.push(c);save(d);res.json(c)});
app.put('/api/courses/:id',auth,(req,res)=>{let d=db();let c=d.courses.find(x=>x.id==req.params.id);Object.assign(c,req.body);save(d);res.json(c)});
app.delete('/api/courses/:id',auth,(req,res)=>{let d=db();d.courses=d.courses.filter(x=>x.id!=req.params.id);save(d);res.json({ok:true})});
app.get('/api/courses',(req,res)=>res.json(db().courses));
app.post('/api/requests',(req,res)=>{let d=db();let r={id:id('req'),date:new Date().toISOString(),status:'تحت المراجعة',payment:'بانتظار السداد',secret:Math.random().toString(36).slice(2,8),...req.body};d.requests.unshift(r);save(d);mail(r.email,'استلام طلب التدريب','تم استلام طلبكم ورقمه: '+r.id);res.json(r)});
app.put('/api/requests/:id',auth,(req,res)=>{let d=db();let r=d.requests.find(x=>x.id==req.params.id);Object.assign(r,req.body);save(d);if(req.body.status)mail(r.email,'تحديث حالة طلب التدريب','حالة طلبك: '+req.body.status);res.json(r)});
app.get('/api/requests',auth,(req,res)=>res.json(db().requests));
app.get('/api/status/:q',(req,res)=>{let q=req.params.q;res.json(db().requests.filter(r=>[r.id,r.email,r.name,r.employeeId,r.nationalId].includes(q)).map(r=>({id:r.id,name:r.name,status:r.status,payment:r.payment,courseId:r.courseId}))) });
app.post('/api/exams',auth,(req,res)=>{let d=db();let e={id:id('exam'),visible:false,questions:[],...req.body};d.exams.push(e);save(d);res.json(e)});
app.put('/api/exams/:id',auth,(req,res)=>{let d=db();let e=d.exams.find(x=>x.id==req.params.id);Object.assign(e,req.body);save(d);res.json(e)});
app.get('/api/exams',(req,res)=>{let all=db().exams;res.json(role(req)?all:all.filter(e=>e.visible))});
app.post('/api/submissions',(req,res)=>{let d=db(),e=d.exams.find(x=>x.id==req.body.examId);let score=0,total=0;(e.questions||[]).forEach((q,i)=>{total+=+q.points||0;if(String(req.body.answers?.[i])===String(q.correct))score+=+q.points||0});let s={id:id('sub'),date:new Date().toISOString(),score,total,status:'تم التصحيح التلقائي',...req.body};d.submissions.unshift(s);save(d);res.json(s)});
app.put('/api/submissions/:id',auth,(req,res)=>{let d=db();let s=d.submissions.find(x=>x.id==req.params.id);Object.assign(s,req.body,{status:'تم التصحيح اليدوي'});save(d);res.json(s)});
app.get('/api/submissions',auth,(req,res)=>res.json(db().submissions));
app.post('/api/certificates',auth,(req,res)=>{let d=db();let c={id:id('cert'),certNo:'NCM-2026-'+String(d.certificates.length+1).padStart(3,'0'),date:new Date().toISOString(),approved:true,...req.body};d.certificates.unshift(c);save(d);mail(c.email,'صدور شهادة التدريب','تم إصدار شهادتك رقم '+c.certNo);res.json(c)});
app.get('/api/certificates/:no',(req,res)=>{let c=db().certificates.find(x=>x.certNo==req.params.no); if(!c)return res.status(404).json({error:'غير موجودة'});res.json(c)});
app.get('/api/certificates',auth,(req,res)=>res.json(db().certificates));
app.post('/api/workflow',auth,(req,res)=>{let d=db();d.workflow=req.body.workflow;save(d);res.json(d.workflow)});
app.get('/api/backup',auth,(req,res)=>res.download(DB,'ncm_lms_backup.json'));
app.post('/api/restore',auth,upload.single('file'),(req,res)=>{let j=JSON.parse(fs.readFileSync(req.file.path,'utf8'));save(j);res.json({ok:true})});
app.get('/api/mailLog',auth,(req,res)=>res.json(db().mailLog)); app.post('/api/testmail',auth,async(req,res)=>res.json(await mail(req.body.to,'رسالة اختبار من منصة NCM','تم تفعيل اختبار البريد.')));
app.listen(PORT,()=>console.log('NCM LMS V10 Enterprise running on '+PORT));
